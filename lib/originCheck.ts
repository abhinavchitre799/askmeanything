/**
 * Origin allowlisting for the public widget endpoint, so a project id copied
 * out of a customer's page source can't be used to run their widget (and spend
 * their AI quota) on someone else's site.
 *
 * SCOPE: browsers set the Origin header and page JavaScript can't forge it, so
 * this stops embedding on other sites. A script outside a browser can omit or
 * fake it; rate limiting (lib/rateLimit.ts) covers that case.
 */
import { domainToHost } from "@/lib/domain";

/**
 * May a page at `requestOrigin` use a project's widget?
 *
 * - No Origin header: yes (not a browser; rate limits still apply).
 * - Served by this app itself (`ownHost`): yes, for the bundled demo pages.
 * - No usable domain on the project: yes, since domain is optional.
 * - Otherwise the site must be the project's domain or a subdomain of it.
 *   http and https both count, as sites are often tested before TLS is set up.
 */
export function isOriginAllowed(
  requestOrigin: string | null,
  domain: string | null,
  ownHost: string | null
): boolean {
  if (!requestOrigin) return true;

  const allowed = domain ? domainToHost(domain) : null;
  if (!allowed) return true;

  let host: string;
  try {
    host = new URL(requestOrigin).host;
  } catch {
    return false; // e.g. "null" from a sandboxed frame
  }
  const base = allowed.replace(/^www\./, "");
  return host === ownHost || host === base || host.endsWith(`.${base}`);
}
