import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { llmConfigSchema, formatZodError } from "@/lib/validation";
import { resolveSubmittedKey } from "@/lib/llm/storedKey";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";
import {
  buildLlmClient,
  resolveLlmConfig,
  LlmConfig,
  LlmError,
} from "@/lib/llm";

export const runtime = "nodejs";

type Ctx = { params: { id: string } };

const DEFAULT_DIMENSION: Record<string, number> = {
  "google-gemini": 768,
  "openai-compatible": 1536,
};

/** Friendly, non-leaking explanation for each typed provider failure. */
const CODE_HELP: Record<LlmError["code"], string> = {
  missing_config:
    "No AI provider is configured for this project yet. Add a key below.",
  invalid_api_key:
    "The provider rejected this API key. Check you pasted it in full, and that it's for the provider selected above.",
  rate_limited:
    "The provider is rate-limiting this key right now. The key itself looks valid — try again shortly.",
  malformed_response:
    "The provider replied in an unexpected format. This usually means the model name is wrong for this provider.",
  request_failed:
    "Could not reach the provider. Check the model name and, for OpenAI-compatible providers, the base URL.",
};

/**
 * POST /api/projects/[id]/llm/test
 *
 * Verifies that a project's AI credentials actually work, by making two real
 * (tiny) calls: one embedding and one chat completion. Without this a bad key
 * saves happily and only fails later in front of a visitor, where errors are
 * deliberately generic.
 *
 * Body is optional. Pass a full config to test credentials BEFORE saving them
 * — worth doing, because saving a changed embedding model wipes the project's
 * indexed content. A config without a key is tested with the stored key; with
 * no body, the project's stored config is tested.
 * The API key is never logged and never echoed back.
 */
export const POST = withOrgAuth<Ctx>(
  async (req: NextRequest, { params }, organizationId) => {
    try {
      const limit = hitAll([
        { key: `keyTestPerOrg:${organizationId}`, rule: LIMITS.keyTestPerOrg },
      ]);
      if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

      const project = await assertProjectInOrg(
        prisma,
        params.id,
        organizationId
      );
      if (!project) return fail("Project not found", 404);

      const body = await req.json().catch(() => null);

      // An unsaved config to test, or fall back to whatever is stored.
      let config: LlmConfig;
      if (body && typeof body.provider === "string") {
        const parsed = llmConfigSchema.safeParse(body);
        if (!parsed.success) return fail(formatZodError(parsed.error), 400);
        const input = parsed.data;
        const stored = await prisma.projectLlmConfig.findUnique({
          where: { projectId: params.id },
        });
        const key = resolveSubmittedKey(input, stored);
        if ("error" in key) return fail(key.error, 400);
        config =
          input.provider === "google-gemini"
            ? {
                provider: "google-gemini",
                apiKey: key.apiKey,
                chatModel: input.chatModel,
                embeddingModel: input.embeddingModel,
                embeddingDimension:
                  input.embeddingDimension ??
                  DEFAULT_DIMENSION["google-gemini"],
              }
            : {
                provider: "openai-compatible",
                apiKey: key.apiKey,
                baseUrl: (input.apiBaseUrl ?? "").replace(/\/+$/, ""),
                chatModel: input.chatModel,
                embeddingModel: input.embeddingModel,
              };
      } else {
        config = await resolveLlmConfig(params.id);
      }

      const client = buildLlmClient(config);

      // --- Embedding check -------------------------------------------------
      // Also confirms the vector width matches what's configured: a mismatch
      // here is why indexing silently produces unsearchable content.
      const expectedDimension =
        config.provider === "google-gemini"
          ? config.embeddingDimension
          : DEFAULT_DIMENSION["openai-compatible"];

      let embedding: number[];
      try {
        embedding = await client.createEmbedding(
          "Connection test from the AskMeAnything admin."
        );
      } catch (err) {
        return ok({
          ok: false,
          stage: "embedding",
          ...describe(err),
        });
      }

      const actualDimension = embedding.length;
      const dimensionMatches =
        config.provider === "openai-compatible" ||
        actualDimension === expectedDimension;

      // --- Chat check ------------------------------------------------------
      try {
        await client.createChatCompletion({
          messages: [
            {
              role: "user",
              content: "Reply with the single word: ready",
            },
          ],
          // Same budget as real answers: thinking models (e.g. Gemini 2.5)
          // can spend a tiny one before emitting any text.
          maxTokens: 800,
        });
      } catch (err) {
        return ok({
          ok: false,
          stage: "chat",
          embeddingDimension: actualDimension,
          ...describe(err),
        });
      }

      return ok({
        ok: dimensionMatches,
        stage: "complete",
        provider: config.provider,
        chatModel: config.chatModel,
        embeddingModel: config.embeddingModel,
        embeddingDimension: actualDimension,
        expectedDimension,
        dimensionMatches,
        message: dimensionMatches
          ? "Both the embedding and chat models responded correctly."
          : `The key and models work, but this embedding model returned ${actualDimension} numbers while the project is set to ${expectedDimension}. Set the embedding dimension to ${actualDimension} (or pick a different model), otherwise indexed content will not be searchable.`,
      });
    } catch (err) {
      // resolveLlmConfig throws LlmError("missing_config") when nothing is set.
      if (err instanceof LlmError) {
        return ok({ ok: false, stage: "config", ...describe(err) });
      }
      return fail(safeMessage(err), 500);
    }
  }
);

/** Turn a thrown provider error into a safe, friendly payload. */
function describe(err: unknown): {
  code: string;
  message: string;
  detail?: string;
} {
  if (err instanceof LlmError) {
    return {
      code: err.code,
      message: CODE_HELP[err.code] ?? "The AI provider rejected the request.",
      // err.message can include a truncated provider body, which is useful for
      // debugging a wrong model name. It never contains the API key.
      detail: err.message,
    };
  }
  return {
    code: "request_failed",
    message: "The test could not be completed.",
    detail: safeMessage(err),
  };
}
