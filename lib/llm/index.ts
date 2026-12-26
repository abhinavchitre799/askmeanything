/**
 * Provider-agnostic entry point.
 *
 * Application code resolves an LlmClient for a project; it never imports a
 * concrete provider and never reads credentials directly.
 */

import { prisma } from "@/lib/prisma";
import { getEnvLlmConfig } from "@/lib/env";
import { decryptSecret } from "@/lib/crypto";
import { LlmClient, LlmConfig, LlmError } from "./types";
import { createOpenAiCompatibleClient } from "./openaiCompatibleClient";
import { createGoogleGeminiClient } from "./googleGeminiClient";
import { withRetries } from "./retry";

export * from "./types";

/** Build a client from a fully-resolved config. */
export function buildLlmClient(config: LlmConfig): LlmClient {
  switch (config.provider) {
    case "openai-compatible":
      return withRetries(createOpenAiCompatibleClient(config));
    case "google-gemini":
      return withRetries(createGoogleGeminiClient(config));
    default:
      throw new LlmError(
        "missing_config",
        `Unsupported LLM provider: ${(config as { provider: string }).provider}`
      );
  }
}

/**
 * Resolve the LLM config for a project: the server's own key, shared by every
 * customer. Projects created when customers brought their own key still work
 * from that stored key on a server that has none configured.
 */
export async function resolveLlmConfig(projectId: string): Promise<LlmConfig> {
  const shared = getEnvLlmConfig();
  if (shared) return shared;

  const stored = await prisma.projectLlmConfig.findUnique({
    where: { projectId },
  });
  if (stored) {
    const apiKey = decryptSecret(stored.apiKeyEncrypted);
    if (stored.provider === "google-gemini") {
      return {
        provider: "google-gemini",
        apiKey,
        chatModel: stored.chatModel,
        embeddingModel: stored.embeddingModel,
        embeddingDimension: stored.embeddingDimension,
      };
    }
    if (stored.provider === "openai-compatible") {
      return {
        provider: "openai-compatible",
        apiKey,
        baseUrl: (stored.apiBaseUrl ?? "").replace(/\/+$/, ""),
        chatModel: stored.chatModel,
        embeddingModel: stored.embeddingModel,
      };
    }
  }

  throw new LlmError(
    "missing_config",
    "No AI provider is configured. Set LLM_PROVIDER and its key (see .env.example)."
  );
}

/** Convenience: resolve a project's config and build its client. */
export async function getLlmClientForProject(
  projectId: string
): Promise<LlmClient> {
  return buildLlmClient(await resolveLlmConfig(projectId));
}
