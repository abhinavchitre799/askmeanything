import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { getEnvLlmConfig } from "@/lib/env";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

type Ctx = { params: { id: string } };

/**
 * GET /api/projects/[id]/status
 *
 * Aggregate setup state for the onboarding checklist: has the project got AI
 * credentials, any sources, any indexed content, and has the widget actually
 * been used yet. One round trip so the dashboard doesn't fan out four calls.
 */
export const GET = withOrgAuth<Ctx>(async (_req, { params }, organizationId) => {
  try {
    const project = await assertProjectInOrg(prisma, params.id, organizationId);
    if (!project) return fail("Project not found", 404);

    const [llmConfig, sourceCount, indexedChunks, conversationCount, lastCrawl] =
      await Promise.all([
        prisma.projectLlmConfig.findUnique({
          where: { projectId: params.id },
          select: { provider: true },
        }),
        prisma.source.count({ where: { projectId: params.id } }),
        prisma.documentChunk.count({ where: { projectId: params.id } }),
        prisma.conversation.count({ where: { projectId: params.id } }),
        prisma.crawlJob.findFirst({
          where: { projectId: params.id },
          orderBy: { createdAt: "desc" },
          select: {
            status: true,
            pagesFound: true,
            pagesIndexed: true,
            errorMessage: true,
          },
        }),
      ]);

    // A global env provider still makes the project answerable, so the
    // checklist must not nag for a key that isn't actually needed locally.
    const envFallback = getEnvLlmConfig() !== null;

    return ok({
      projectId: project.id,
      name: project.name,
      domain: project.domain,
      hasAi: !!llmConfig || envFallback,
      aiSource: llmConfig ? "project" : envFallback ? "environment" : null,
      hasSource: sourceCount > 0,
      sourceCount,
      hasIndexedContent: indexedChunks > 0,
      chunkCount: indexedChunks,
      widgetUsed: conversationCount > 0,
      conversationCount,
      lastCrawl,
    });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
