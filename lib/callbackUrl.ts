/**
 * Only ever redirect within the app — never to an absolute/external URL.
 * Browsers strip ASCII tab/newline/CR characters wherever they appear, and
 * normalize backslashes to forward slashes, before resolving a URL — so
 * something like "/\t/evil.com" or "/\evil.com" can become the
 * protocol-relative "//evil.com" by the time it's actually navigated to.
 * Validate against that normalized form, not the raw string.
 */
export function safeCallbackUrl(raw: string | null): string {
  if (!raw) return "/admin";
  const normalized = raw.replace(/[\t\r\n]/g, "").replace(/\\/g, "/");
  if (!normalized.startsWith("/") || normalized.startsWith("//")) {
    return "/admin";
  }
  return raw;
}
