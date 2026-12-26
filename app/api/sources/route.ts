import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/** GET /api/sources?projectId=...   list a project's sources + latest crawl job. */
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
