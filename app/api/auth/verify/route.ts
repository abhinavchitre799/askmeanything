import { NextRequest } from "next/server";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { verifyEmailSchema } from "@/lib/validation";
import { verifyEmail } from "@/lib/verification";

export const runtime = "nodejs";

/**
 * POST /api/auth/verify   { token }
 * Called by the button on /verify. Opening the emailed link isn't enough,
 * because mail scanners open links too.
 */
export async function POST(req: NextRequest) {
  try {
    const limit = hitAll([
      { key: `verify:ip:${clientIp(req)}`, rule: LIMITS.verifyPerIp },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    const parsed = verifyEmailSchema.safeParse(
      await req.json().catch(() => null)
    );
    if (!parsed.success || !(await verifyEmail(parsed.data.token))) {
      return fail(
        "This link has expired or isn't valid. Sign in to get a new one.",
        400
      );
    }
    return ok({ verified: true });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
}
