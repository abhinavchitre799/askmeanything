import { LlmClient, LlmError } from "./types";

/** Waits before the 2nd and 3rd attempts. Short, because a visitor is waiting. */
const RETRY_DELAYS_MS = [800, 2000];

/**
 * True when the provider itself reported a temporary fault (overloaded, bad
 * gateway...). Rate limits are excluded: retrying at once only uses up quota.
 */
export function isTransientLlmError(err: unknown): boolean {
  return (
    err instanceof LlmError &&
    err.status !== undefined &&
    [500, 502, 503, 504].includes(err.status)
  );
}

async function withRetry<T>(call: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await call();
    } catch (err) {
      if (!isTransientLlmError(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return call();
}

/** Wrap any provider client so brief outages don't surface as failures. */
export function withRetries(client: LlmClient): LlmClient {
  return {
    createEmbedding: (text) => withRetry(() => client.createEmbedding(text)),
    createChatCompletion: (args) =>
      withRetry(() => client.createChatCompletion(args)),
    readFile: (args) => withRetry(() => client.readFile(args)),
  };
}
