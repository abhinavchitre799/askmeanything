import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/**
 * GET /api/admin/conversations?projectId=...
 * List a project's conversations (most recent first) with a message count and
 * a preview of the first user message.
 */
export const GET = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return fail("projectId query parameter is required", 400);
    }

    const [project, conversations] = await Promise.all([
      assertProjectInOrg(prisma, projectId, organizationId),
      prisma.conversation.findMany({
        where: { projectId },
        orderBy: { updatedAt: "desc" },
        take: 100,
        include: {
          _count: { select: { messages: true } },
          messages: {
            where: { role: "user" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { content: true },
          },
        },
      }),
    ]);
    if (!project) {
      return fail("Project not found", 404);
    }

    // Flatten the first-user-message into a `preview` field.
    const result = conversations.map((c) => {
      const { messages, ...rest } = c;
      return { ...rest, preview: messages[0]?.content ?? null };
    });

    return ok(result);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
