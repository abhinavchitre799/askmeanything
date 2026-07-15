import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/**
 * GET /api/admin/conversations/:id
 * Load a single conversation with its full message transcript.
 */
export const GET = withOrgAuth<{ params: { id: string } }>(
  async (_req, { params }, organizationId) => {
    try {
      // Org ownership is scoped directly in the query (via the Project
      // relation) rather than fetched-then-compared, so it can't be
      // accidentally bypassed by a future edit that forgets the check.
      const conversation = await prisma.conversation.findFirst({
        where: { id: params.id, project: { organizationId } },
        include: {
          messages: { orderBy: { createdAt: "asc" } },
        },
      });

      if (!conversation) {
        return fail("Conversation not found", 404);
      }

      return ok(conversation);
    } catch (err) {
      return fail(safeMessage(err), 500);
    }
  }
);
