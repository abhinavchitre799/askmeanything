import { NextRequest } from "next/server";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { resetPassword } from "@/lib/passwordReset";
import { formatZodError, resetPasswordSchema } from "@/lib/validation";

export const runtime = "nodejs";

/** POST /api/auth/reset-password   { token, password } */
export async function POST(req: NextRequest) {
  try {
    const limit = hitAll([
      { key: `reset:ip:${clientIp(req)}`, rule: LIMITS.resetPerIp },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    const parsed = resetPasswordSchema.safeParse(
      await req.json().catch(() => null)
    );
    if (!parsed.success) return fail(formatZodError(parsed.error), 400);

    if (!(await resetPassword(parsed.data.token, parsed.data.password))) {
      return fail("This link has expired or was already used. Ask for a new one.", 400);
    }
    return ok({ reset: true });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
}
