/**
 * Email verification links: a signed "this user owns this address until then",
 * so nothing has to be stored.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isEmailConfirmationRequired } from "@/lib/env";
import { prisma } from "@/lib/prisma";

const VALID_MS = 24 * 60 * 60_000;

function sign(payload: string): Buffer {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) throw new Error("AUTH_SECRET must be set.");
  return createHmac("sha256", secret).update(`verify-email:${payload}`).digest();
}

export function createVerificationToken(user: { id: string; email: string }) {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      email: user.email,
      exp: Date.now() + VALID_MS,
    })
  ).toString("base64url");
  return `${payload}.${sign(payload).toString("base64url")}`;
}

const payloadSchema = z.object({
  id: z.string(),
  email: z.string(),
  exp: z.number(),
});

/** The signed contents of a token, or null if it's forged or malformed. */
function readToken(token: string) {
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;

  const expected = sign(payload);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  try {
    return payloadSchema.parse(
      JSON.parse(Buffer.from(payload, "base64url").toString())
    );
  } catch {
    return null;
  }
}

/** Mark the token's user as verified. False if the token is bad or expired. */
export async function verifyEmail(token: string): Promise<boolean> {
  const contents = readToken(token);
  if (!contents || Date.now() > contents.exp) return false;
  const { id, email } = contents;

  const user = await prisma.user.findFirst({ where: { id, email } });
  if (!user) return false;
  if (!user.emailVerifiedAt) {
    await prisma.user.update({
      where: { id },
      data: { emailVerifiedAt: new Date() },
    });
  }
  return true;
}

export const UNVERIFIED_MESSAGE =
  "Confirm your email address first, using the link we emailed you.";

/**
 * Whether the organization may use what costs us money: it has a confirmed
 * email address, or we don't ask for one.
 */
export async function isOrgVerified(organizationId: string): Promise<boolean> {
  if (!isEmailConfirmationRequired()) return true;
  const count = await prisma.user.count({
    where: { organizationId, emailVerifiedAt: { not: null } },
  });
  return count > 0;
}
