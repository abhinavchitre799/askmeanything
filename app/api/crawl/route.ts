import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { createCrawlSchema, formatZodError } from "@/lib/validation";
import { runCrawl } from "@/lib/crawler";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/**
 * POST /api/crawl   queue a crawl for a source and kick it off.
 * GET  /api/crawl?projectId=...   list recent crawl jobs.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const limit = hitAll([
      { key: `crawlPerOrg:${organizationId}`, rule: LIMITS.crawlPerOrg },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    const body = await req.json();
    const parsed = createCrawlSchema.safeParse(body);
    if (!parsed.success) {
      return fail(formatZodError(parsed.error), 400);
    }
    const { projectId, sourceId } = parsed.data;

    // Verify the project belongs to the caller's org, and the source exists
    // under it, in parallel (both reads are independent of each other).
    const [project, source] = await Promise.all([
      assertProjectInOrg(prisma, projectId, organizationId),
      prisma.source.findFirst({ where: { id: sourceId, projectId }, select: { id: true } }),
    ]);
    if (!project) {
      return fail("Project not found", 404);
    }
    if (!source) {
      return fail("Source not found for project", 404);
    }

    const job = await prisma.crawlJob.create({
      data: { projectId, sourceId, status: "queued" },
      select: { id: true },
    });
    const jobId = job.id;

    // TODO(production): replace this fire-and-forget call with a real job queue
    // (e.g. BullMQ / a worker). Running in-process means the crawl dies if the
    // serverless function is recycled. For the MVP we intentionally do NOT await.
    void runCrawl({ projectId, sourceId, jobId }).catch(async (err) => {
      await prisma.crawlJob
        .update({
          where: { id: jobId },
          data: {
            status: "failed",
            errorMessage: safeMessage(err),
            finishedAt: new Date(),
          },
        })
        .catch(() => {
          /* best-effort: nothing more we can safely do here */
        });
    });

    return ok({ jobId, status: "queued" }, 202);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

export const GET = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return fail("projectId query parameter is required", 400);
    }

    const [project, jobs] = await Promise.all([
      assertProjectInOrg(prisma, projectId, organizationId),
      prisma.crawlJob.findMany({
        where: { projectId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    if (!project) {
      return fail("Project not found", 404);
    }

    return ok(jobs);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
