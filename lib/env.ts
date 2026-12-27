/**
 * Centralised, validated access to environment variables.
 *
 * We never hardcode API keys or model names; everything provider-specific is
 * read here and surfaced with clear errors. Import the small helpers rather
 * than reading process.env directly elsewhere.
 */

import type { LlmConfig } from "@/lib/llm/types";

export type LlmProvider = "openai-compatible" | "google-gemini";

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Set it in your .env file (see .env.example).`
    );
  }
  return value;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getDatabaseUrl(): string {
  return required("DATABASE_URL");
}

/** Public address of this app, used in emailed links. */
export function getAppUrl(): string {
  const url = optionalString("AUTH_URL") ?? optionalString("APP_URL");
  return (url ?? "http://localhost:3000").replace(/\/+$/, "");
}

function optionalString(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/** Vector dimension requested from the embedding model. */
export function getEmbeddingDimension(): number {
  return optionalNumber("EMBEDDING_DIMENSION", 768);
}

/**
 * The AI provider every customer's website uses, from environment variables.
 * Returns null (never throws) when not fully configured.
 */
export function getEnvLlmConfig(): LlmConfig | null {
  const provider = optionalString("LLM_PROVIDER");
  if (provider === "google-gemini") {
    const apiKey = optionalString("GOOGLE_GEMINI_API_KEY");
    const chatModel = optionalString("GOOGLE_GEMINI_CHAT_MODEL");
    const embeddingModel = optionalString("GOOGLE_GEMINI_EMBEDDING_MODEL");
    if (!apiKey || !chatModel || !embeddingModel) return null;
    return {
      provider: "google-gemini",
      apiKey,
      chatModel,
      embeddingModel,
      embeddingDimension: getEmbeddingDimension(),
    };
  }
  if (provider === "openai-compatible") {
    const baseUrl = optionalString("LLM_API_BASE_URL");
    const apiKey = optionalString("LLM_API_KEY");
    const chatModel = optionalString("LLM_CHAT_MODEL");
    const embeddingModel = optionalString("LLM_EMBEDDING_MODEL");
    if (!baseUrl || !apiKey || !chatModel || !embeddingModel) return null;
    return {
      provider: "openai-compatible",
      baseUrl: baseUrl.replace(/\/+$/, ""),
      apiKey,
      chatModel,
      embeddingModel,
    };
  }
  return null;
}

/**
 * Live-crawl fallback: when the knowledge base can't answer a question, the
 * chat flow can crawl a few pages of the project's website on demand and index
 * them, then retry retrieval. Disable by setting LIVE_CRAWL_FALLBACK="false".
 */
export function isLiveCrawlFallbackEnabled(): boolean {
  const raw = process.env.LIVE_CRAWL_FALLBACK?.trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "off";
}

/**
 * Whether user-supplied URLs (crawl targets, AI base URLs) may point at
 * private/loopback addresses. Defaults to on under `next dev`, so the bundled
 * demo site and a local Ollama work, and off everywhere else.
 */
export function allowPrivateCrawlTargets(): boolean {
  const raw = process.env.ALLOW_PRIVATE_CRAWL_TARGETS?.trim().toLowerCase();
  if (raw) return raw === "true";
  return process.env.NODE_ENV === "development";
}

/** Max pages fetched during an on-demand live-crawl fallback (kept small for latency). */
export function getLiveCrawlMaxPages(): number {
  return optionalNumber("LIVE_CRAWL_MAX_PAGES", 5);
}

/**
 * Cosine-similarity threshold below which retrieved chunks are considered
 * insufficient and the live-crawl fallback is triggered. Model-dependent;
 * tune per embedding model. Range roughly 0..1 for normalized embeddings.
 */
export function getRetrievalMinSimilarity(): number {
  return optionalNumber("RETRIEVAL_MIN_SIMILARITY", 0.3);
}

/**
 * Whether crawls may open pages in a headless browser, for sites built with
 * JavaScript. Off unless asked for: it needs a server with about 2 GB of memory.
 */
export function isJavaScriptRenderingEnabled(): boolean {
  return optionalString("RENDER_JAVASCRIPT") === "true";
}

/**
 * Whether new customers must confirm their email address before using anything
 * that costs us money. Needs email sending to be set up.
 */
export function isEmailConfirmationRequired(): boolean {
  return optionalString("REQUIRE_EMAIL_CONFIRMATION") === "true";
}

/** Where people can write to us, shown on the legal pages. */
export function getContactEmail(): string | null {
  return optionalString("CONTACT_EMAIL") ?? null;
}

/** The website in this app whose chat runs on our own homepage, if any. */
export function getHomepageProjectId(): string | null {
  return optionalString("HOMEPAGE_PROJECT_ID") ?? null;
}
