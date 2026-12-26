import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { ok, fail, safeMessage } from "@/lib/http";
import { formatZodError, updateProjectSchema } from "@/lib/validation";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

type Ctx = { params: { id: string } };

/** GET a single project in the caller's organization. */
export const GET = withOrgAuth<Ctx>(async (_req, { params }, organizationId) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: params.id, organizationId },
      include: { _count: { select: { sources: true, documents: true } } },
    });
    if (!project) return fail("Project not found", 404);
    return ok(project);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

/** PATCH the project's domain, which decides where its widget may run. */
export const PATCH = withOrgAuth<Ctx>(
  async (req: NextRequest, { params }, organizationId) => {
    try {
      const parsed = updateProjectSchema.safeParse(
        await req.json().catch(() => null)
      );
      if (!parsed.success) return fail(formatZodError(parsed.error), 400);

      const project = await assertProjectInOrg(
        prisma,
        params.id,
        organizationId
      );
      if (!project) return fail("Project not found", 404);

      return ok(
        await prisma.project.update({
          where: { id: params.id },
          data: { domain: parsed.data.domain },
        })
      );
    } catch (err) {
      return fail(safeMessage(err), 500);
    }
  }
);

/**
 * DELETE a project and everything under it.
 *
 * Sources, documents, chunks, conversations, crawl jobs, widget settings and
 * the stored LLM config all cascade from the Project FK (see schema.prisma),
 * so a single delete is sufficient — no manual child cleanup.
 *
 * This is irreversible and will break any widget still embedded on a live
 * site using this project id, which the UI warns about before calling.
 */
export const DELETE = withOrgAuth<Ctx>(
  async (_req, { params }, organizationId) => {
    try {
      // Scoped existence check first, so a cross-org id is a 404 rather than
      // a delete attempt that Prisma would reject on its own terms.
      const project = await assertProjectInOrg(
        prisma,
        params.id,
        organizationId
      );
      if (!project) return fail("Project not found", 404);

      await prisma.project.delete({ where: { id: params.id } });

      return ok({ deleted: true, id: params.id });
    } catch (err) {
      return fail(safeMessage(err), 500);
    }
  }
);
