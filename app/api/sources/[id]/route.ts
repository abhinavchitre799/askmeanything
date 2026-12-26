import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

type Ctx = { params: { id: string } };

/**
 * DELETE a source and the content indexed from it.
 *
 * Documents (and their chunks) plus crawl jobs cascade from the Source FK, so
 * removing the source removes exactly the content it contributed and leaves
 * other sources in the project untouched.
 *
 * Tenant check is indirect: load the source, then confirm its project belongs
 * to the caller's organization. A source id from another org returns 404,
 * identical to one that doesn't exist.
 */
export const DELETE = withOrgAuth<Ctx>(
  async (_req, { params }, organizationId) => {
    try {
      const source = await prisma.source.findUnique({
        where: { id: params.id },
        select: { id: true, projectId: true },
      });
      if (!source) return fail("Source not found", 404);

      const project = await assertProjectInOrg(
        prisma,
        source.projectId,
        organizationId
      );
      if (!project) return fail("Source not found", 404);

      await prisma.source.delete({ where: { id: params.id } });

      return ok({ deleted: true, id: params.id });
    } catch (err) {
      return fail(safeMessage(err), 500);
    }
  }
);
