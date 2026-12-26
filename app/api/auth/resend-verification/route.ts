import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ok, fail, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { sendVerificationEmail } from "@/lib/email";

export const runtime = "nodejs";

/** POST /api/auth/resend-verification   email the signed-in user a new link. */
export async function POST() {
  const session = await auth();
  const user = await prisma.user.findUnique({
    where: { id: session?.user?.id ?? "" },
  });
  if (!user) return fail("Unauthorized", 401);
  if (user.emailVerifiedAt) return ok({ sent: false });

  const limit = hitAll([
    { key: `resend:${user.id}`, rule: LIMITS.resendPerUser },
    { key: `resend:day:${user.id}`, rule: LIMITS.resendPerUserDaily },
  ]);
  if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

  try {
    await sendVerificationEmail(user);
    return ok({ sent: true });
  } catch (err) {
    console.error("[resend] Could not send the verification email", err);
    return fail("We couldn't send the email. Please try again later.", 503);
  }
}
