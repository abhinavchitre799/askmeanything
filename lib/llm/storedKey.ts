import { decryptSecret } from "@/lib/crypto";
import type { LlmConfigInput } from "@/lib/validation";

const trimSlashes = (url: string | null | undefined) =>
  (url ?? "").replace(/\/+$/, "");

/**
 * Pick the API key for a submitted config: the one supplied, or the stored one
 * when the field was left blank. A stored key is only reused for the provider
 * and base URL it was saved with, so it can never be sent to a different host.
 */
export function resolveSubmittedKey(
  input: LlmConfigInput,
  stored: {
    provider: string;
    apiBaseUrl: string | null;
    apiKeyEncrypted: string;
  } | null
): { apiKey: string } | { error: string } {
  if (input.apiKey) return { apiKey: input.apiKey };
  if (!stored) return { error: "Enter an API key." };
  if (
    stored.provider !== input.provider ||
    (input.provider === "openai-compatible" &&
      trimSlashes(stored.apiBaseUrl) !== trimSlashes(input.apiBaseUrl))
  ) {
    return {
      error: "Enter the API key again when changing the provider or base URL.",
    };
  }
  try {
    return { apiKey: decryptSecret(stored.apiKeyEncrypted) };
  } catch {
    return { error: "The saved key can't be read. Enter it again." };
  }
}
