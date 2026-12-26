/** Host (with port, if any) of a typed domain or URL, or null if unusable. */
export function domainToHost(domain: string): string | null {
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const url = new URL(
      /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
    );
    const valid = url.hostname === "localhost" || url.hostname.includes(".");
    return valid ? url.host : null;
  } catch {
    return null;
  }
}
