/**
 * SSRF protection for the crawler.
 *
 * Anyone can sign up and point a crawl at any URL, which turns this server
 * into a fetch proxy sitting inside our own network. Without this guard a
 * signup can read cloud metadata (169.254.169.254), reach internal services
 * on 10.x / 172.16.x / 192.168.x, or hit 127.0.0.1 — including our own
 * Postgres and admin API.
 *
 * Checks are done on the RESOLVED IP, not the hostname, because a public
 * hostname can resolve to a private address (DNS rebinding). Redirects are
 * followed manually by the caller so every hop gets checked too.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { allowPrivateCrawlTargets } from "@/lib/env";

export interface UrlVerdict {
  allowed: boolean;
  /** Safe to show an admin; never contains internal detail beyond the host. */
  reason?: string;
}

/** Parse "a.b.c.d" into octets, or null if not a dotted-quad. */
function ipv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((p) => Number(p));
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return octets;
}

/** True for any IPv4 address that is not publicly routable. */
function isPrivateIpv4(ip: string): boolean {
  const o = ipv4Octets(ip);
  if (!o) return false;
  const [a, b] = o;

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && o[1] === 0 && o[2] === 0) return true; // IETF protocol assignments
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

/** Expand an IPv6 address (already validated by isIP) to eight 16-bit groups. */
function ipv6Groups(ip: string): number[] | null {
  let addr = ip.toLowerCase().split("%")[0]; // strip zone index

  // Rewrite a dotted-quad tail as two hex groups.
  const tail = addr.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const o = ipv4Octets(tail[2]);
    if (!o) return null;
    const hi = ((o[0] << 8) | o[1]).toString(16);
    const lo = ((o[2] << 8) | o[3]).toString(16);
    addr = `${tail[1]}${hi}:${lo}`;
  }

  const [head, rest] = addr.split("::");
  const left = head ? head.split(":") : [];
  const right = rest ? rest.split(":") : [];
  const fill = rest === undefined ? 0 : 8 - left.length - right.length;
  if (fill < 0) return null;
  const groups = [...left, ...Array<string>(fill).fill("0"), ...right].map(
    (g) => parseInt(g, 16)
  );
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff)
    ? groups
    : null;
}

/**
 * True for any IPv6 address that is not publicly routable. Works on numeric
 * groups because URL rewrites ::ffff:127.0.0.1 as ::ffff:7f00:1.
 */
function isPrivateIpv6(ip: string): boolean {
  const g = ipv6Groups(ip);
  if (!g) return true; // unparseable: fail closed

  const embeddedIpv4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);

  // ::/96 (incl. :: and ::1, which map to 0.0.0.x) and ::ffff:0:0/96.
  if (zeros(6) || (zeros(5) && g[5] === 0xffff)) {
    return isPrivateIpv4(embeddedIpv4);
  }
  // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isPrivateIpv4(embeddedIpv4);
  }

  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xff80) === 0xfe80) return true; // fe80::/10 + fec0::/10
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

function isPrivateIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return false;
}

/**
 * Decide whether the crawler may fetch this URL.
 *
 * Set ALLOW_PRIVATE_CRAWL_TARGETS=true to permit private addresses — needed
 * to crawl the bundled demo site on localhost during development. It must
 * stay off in production.
 */
export async function checkCrawlUrl(rawUrl: string): Promise<UrlVerdict> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: "Not a valid URL." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {
      allowed: false,
      reason: `Unsupported scheme "${url.protocol}" — only http and https are crawled.`,
    };
  }

  if (allowPrivateCrawlTargets()) return { allowed: true };

  const hostname = url.hostname.replace(/^\[|\]$/g, ""); // unwrap [::1]

  // A literal IP needs no DNS round trip.
  if (isIP(hostname)) {
    return isPrivateIp(hostname)
      ? { allowed: false, reason: `${hostname} is a private or reserved address.` }
      : { allowed: true };
  }

  // ".localhost" is reserved and always loops back, whatever DNS says.
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    return { allowed: false, reason: `${hostname} resolves to this machine.` };
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    return { allowed: false, reason: `Could not resolve ${hostname}.` };
  }
  if (addresses.length === 0) {
    return { allowed: false, reason: `Could not resolve ${hostname}.` };
  }

  // Reject if ANY resolved address is private: a host that returns both a
  // public and a private record would otherwise be a rebinding window.
  const bad = addresses.find((a) => isPrivateIp(a.address));
  if (bad) {
    return {
      allowed: false,
      reason: `${hostname} resolves to the private address ${bad.address}.`,
    };
  }

  return { allowed: true };
}
