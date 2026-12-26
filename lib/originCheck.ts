/**
 * Origin allowlisting for the public widget endpoint.
 *
 * The widget is embedded cross-domain, so /api/chat must send CORS headers.
 * It previously sent `Access-Control-Allow-Origin: *`, which let anyone lift a
 * customer's projectId out of their page source and serve the widget from
 * their own site, spending the project owner's quota.
 *
 * SCOPE, honestly: the Origin header is set by browsers and cannot be forged
 * by page JavaScript, so this reliably stops the "embed someone else's widget"
 * case. It does NOT stop a script with curl, which can omit or fake the header
 * entirely. Rate limiting (lib/rateLimit.ts) and per-plan usage caps are what
 * defend against that. Treat this as scoping, not as a security boundary.
 */

/** Normalize a stored domain into an origin host, or null if unusable. */
function toHost(domain: string): string | null {
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    // Accept bare hosts ("example.com"), full URLs, and host:port forms.
    const withScheme = /^[a-z]+:\/\//.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(withScheme);
    return url.host || null;
  } catch {
    return null;
  }
}

/**
 * Origins a project's widget may be served from, derived from Project.domain.
 *
 * Both schemes are allowed because customers legitimately test over plain
 * http before their TLS is set up, and `www.` is included because a domain
 * typed as "example.com" is nearly always also served at "www.example.com".
 */
export function allowedOriginsForDomain(domain: string | null): string[] {
  if (!domain) return [];
  const host = toHost(domain);
  if (!host) return [];

  const hosts = new Set<string>([host]);
  if (host.startsWith("www.")) hosts.add(host.slice(4));
  else hosts.add(`www.${host}`);

  const origins: string[] = [];
  for (const h of hosts) {
    origins.push(`https://${h}`);
    origins.push(`http://${h}`);
  }
  return origins;
}

export interface OriginDecision {
  /** False only when an Origin was presented and it is not allowed. */
  allow: boolean;
  /** Value for Access-Control-Allow-Origin, or null to omit the header. */
  headerValue: string | null;
}

/**
 * Decide whether a request may use a project's widget.
 *
 * - No domain configured on the project -> allow any origin. Domain is an
 *   optional field, so requiring it here would break every existing project.
 * - No Origin header -> allow. Non-browser callers (the documented curl
 *   example, server-side integrations, health checks) send none, and there is
 *   nothing meaningful to check. Rate limits still apply.
 * - Origin present and allowed -> echo it back, never "*", so credentials and
 *   caches behave correctly.
 * - Origin present and not allowed -> reject.
 */
export function decideOrigin(
  requestOrigin: string | null,
  domain: string | null
): OriginDecision {
  const allowlist = allowedOriginsForDomain(domain);

  if (allowlist.length === 0) {
    return { allow: true, headerValue: requestOrigin || "*" };
  }
  if (!requestOrigin) {
    return { allow: true, headerValue: null };
  }

  const normalized = requestOrigin.trim().toLowerCase().replace(/\/+$/, "");
  const allow = allowlist.includes(normalized);
  return { allow, headerValue: allow ? requestOrigin : null };
}
