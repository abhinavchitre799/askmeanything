import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { createSourceSchema, formatZodError } from "@/lib/validation";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/**
 * POST /api/sources    create a knowledge source for a project.
 * GET  /api/sources?projectId=...   list a project's sources + latest crawl job.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const body = await req.json();
    const parsed = createSourceSchema.safeParse(body);
    if (!parsed.success) {
      return fail(formatZodError(parsed.error), 400);
    }
    const { projectId, type, url, title } = parsed.data;

    if ((type === "website" || type === "sitemap") && !url) {
      return fail(`url is required for ${type} sources`, 400);
    }

    const project = await assertProjectInOrg(prisma, projectId, organizationId);
    if (!project) {
      return fail("Project not found", 404);
    }

    const source = await prisma.source.create({
      data: {
        projectId,
        type,
        url: url ?? null,
        title: title ?? null,
        status: "pending",
      },
    });

    return ok(source, 201);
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

    const [project, sources] = await Promise.all([
      assertProjectInOrg(prisma, projectId, organizationId),
      prisma.source.findMany({
        where: { projectId },
        orderBy: { createdAt: "desc" },
        include: {
          crawlJobs: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      }),
    ]);
    if (!project) {
      return fail("Project not found", 404);
    }

    return ok(sources);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
