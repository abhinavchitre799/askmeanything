import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { isEmailConfirmationRequired } from "@/lib/env";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { sendVerificationEmail } from "@/lib/email";
import { signupSchema, formatZodError } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * POST /api/auth/signup
 * Public. Creates a brand-new Organization + the first User under it
 * (self-serve multi-tenant: every signup is its own tenant). The client then
 * signs in via NextAuth's Credentials provider.
 */
export async function POST(req: NextRequest) {
  try {
    const limit = hitAll([
      { key: `signup:ip:${clientIp(req)}`, rule: LIMITS.signupPerIp },
      { key: "signup:all", rule: LIMITS.signupTotal },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    const body = await req.json().catch(() => null);
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return fail(formatZodError(parsed.error), 400);
    }
    const { email, password, organizationName } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return fail("An account with this email already exists", 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: organizationName },
      });
      return tx.user.create({
        data: {
          email,
          passwordHash,
          organizationId: organization.id,
        },
      });
    });

    // In the background: the account is fine without it, and the dashboard
    // offers to send another.
    if (isEmailConfirmationRequired()) {
      void sendVerificationEmail(user).catch((err) =>
        console.error("[signup] Could not send the verification email", err)
      );
    }

    return ok({ id: user.id, email: user.email }, 201);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
}
