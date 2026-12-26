import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/** GET /api/projects   list the organization's websites. New ones: /api/websites. */
export const GET = withOrgAuth(async (_req, _ctx, organizationId) => {
  try {
    const projects = await prisma.project.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { sources: true, documents: true } } },
    });
    return ok(projects);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
