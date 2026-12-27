import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/** DELETE a lead, for example when the person asks. */
export const DELETE = withOrgAuth<{ params: { id: string } }>(
  async (_req, { params }, organizationId) => {
    try {
      const { count } = await prisma.lead.deleteMany({
        where: { id: params.id, project: { organizationId } },
      });
      if (count === 0) return fail("Lead not found", 404);
      return ok({ deleted: true });
    } catch (err) {
      return fail(safeMessage(err), 500);
    }
  }
);
