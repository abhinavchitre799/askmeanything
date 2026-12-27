import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { canSendEmail, sendPasswordResetEmail } from "@/lib/email";
import { forgotPasswordSchema, formatZodError } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * POST /api/auth/forgot-password   { email }
 * Emails a reset link. The reply is the same whether or not the account
 * exists, and doesn't wait for the email, so it can't be used to find out.
 */
export async function POST(req: NextRequest) {
  try {
    const parsed = forgotPasswordSchema.safeParse(
      await req.json().catch(() => null)
    );
    if (!parsed.success) return fail(formatZodError(parsed.error), 400);
    const { email } = parsed.data;

    const limit = hitAll([
      { key: `forgot:ip:${clientIp(req)}`, rule: LIMITS.forgotPerIp },
      { key: `forgot:email:${email}`, rule: LIMITS.forgotPerEmail },
      { key: "forgot:all", rule: LIMITS.forgotTotal },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    if (!canSendEmail()) {
      return fail("We can't send reset emails right now. Please try again later.", 503);
    }

    void prisma.user
      .findUnique({ where: { email } })
      .then((user) => user && sendPasswordResetEmail(user))
      .catch((err) =>
        console.error("[forgot] Could not send the reset email", err)
      );
    return ok({ sent: true });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
}
