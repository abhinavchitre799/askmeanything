/**
 * Fixed-window rate limiting for the public surface.
 *
 * Deliberately dependency-free and in-process, matching the rest of the app
 * (no SDKs, no service clients). That carries one important limitation:
 *
 *   !! Counters live in this process's memory. They are NOT shared between
 *   !! instances and are lost on restart. On a single self-hosted Node
 *   !! process this is accurate. On Vercel/serverless or behind more than one
 *   !! replica, each instance keeps its own counters, so the effective limit
 *   !! is roughly (limit x instances).
 *
 * Swap `hit()` for Redis/Upstash before scaling horizontally — every caller
 * goes through that one function, so nothing else needs to change.
 */

export interface RateRule {
  /** Max requests allowed within the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface RateVerdict {
  allowed: boolean;
  remaining: number;
  /** Seconds until the window resets — used for the Retry-After header. */
  retryAfterSec: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** Expired buckets are only swept periodically, to keep hit() O(1). */
const SWEEP_INTERVAL_MS = 60_000;
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Count one request against `key` and report whether it is allowed.
 * Call once per request per rule — it has side effects.
 */
export function hit(key: string, rule: RateRule): RateVerdict {
  const now = Date.now();
  sweep(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return { allowed: true, remaining: rule.limit - 1, retryAfterSec: 0 };
  }

  existing.count += 1;
  const allowed = existing.count <= rule.limit;
  return {
    allowed,
    remaining: Math.max(0, rule.limit - existing.count),
    retryAfterSec: allowed
      ? 0
      : Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Apply several rules at once and return the first that trips. Checking every
 * rule (rather than stopping at the first failure) keeps counters consistent,
 * so a blocked caller still accrues against the longer windows.
 */
export function hitAll(
  checks: Array<{ key: string; rule: RateRule }>
): RateVerdict {
  let worst: RateVerdict | null = null;
  for (const { key, rule } of checks) {
    const verdict = hit(key, rule);
    if (!verdict.allowed && (!worst || verdict.retryAfterSec > worst.retryAfterSec)) {
      worst = verdict;
    }
  }
  return worst ?? { allowed: true, remaining: 0, retryAfterSec: 0 };
}

/**
 * Best-effort client IP.
 *
 * Callers can send their own `x-forwarded-for`, and proxies append to it, so
 * its first entry can't be trusted. Set CLIENT_IP_HEADER to the header your
 * host overwrites with the real address (`cf-connecting-ip` on Render or
 * Cloudflare). Otherwise the last entry is used: the one added by the nearest
 * proxy. Per-project and per-email limits don't depend on the IP at all.
 */
export function clientIp(req: Request): string {
  const trusted = process.env.CLIENT_IP_HEADER?.trim();
  if (trusted) return req.headers.get(trusted)?.trim() || "unknown";
  const hops = req.headers.get("x-forwarded-for")?.split(",");
  return hops?.at(-1)?.trim() || "unknown";
}

/** Reset all counters. Test-only helper. */
export function __resetRateLimits() {
  buckets.clear();
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Every limit in one place. */
export const LIMITS = {
  chatPerIp: { limit: 15, windowMs: MINUTE },
  chatPerProject: { limit: 60, windowMs: MINUTE },
  leadPerIp: { limit: 10, windowMs: HOUR },
  leadPerVisitor: { limit: 5, windowMs: DAY },
  leadPerProject: { limit: 30, windowMs: HOUR },
  signupPerIp: { limit: 10, windowMs: HOUR },
  signupTotal: { limit: 200, windowMs: HOUR },
  verifyPerIp: { limit: 30, windowMs: HOUR },
  resendPerUser: { limit: 3, windowMs: HOUR },
  resendPerUserDaily: { limit: 6, windowMs: DAY },
  forgotPerIp: { limit: 10, windowMs: HOUR },
  forgotPerEmail: { limit: 3, windowMs: HOUR },
  forgotTotal: { limit: 100, windowMs: HOUR },
  resetPerIp: { limit: 20, windowMs: HOUR },
  loginPerIpAndEmail: { limit: 10, windowMs: 15 * MINUTE },
  loginPerIp: { limit: 50, windowMs: 15 * MINUTE },
  loginPerEmail: { limit: 50, windowMs: 15 * MINUTE },
  billingPerOrg: { limit: 20, windowMs: 10 * MINUTE },
  crawlPerOrg: { limit: 30, windowMs: HOUR },
  uploadPerOrg: { limit: 60, windowMs: HOUR },
} satisfies Record<string, RateRule>;
