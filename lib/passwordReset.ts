/**
 * Password reset links. Signed with the user's current password hash, so a
 * link stops working once it's used and nothing has to be stored.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const VALID_MS = 60 * 60_000;

function sign(payload: string, passwordHash: string): Buffer {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) throw new Error("AUTH_SECRET must be set.");
  return createHmac("sha256", secret)
    .update(`reset-password:${payload}:${passwordHash}`)
    .digest();
}

export function createResetToken(user: { id: string; passwordHash: string }) {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, exp: Date.now() + VALID_MS })
  ).toString("base64url");
  return `${payload}.${sign(payload, user.passwordHash).toString("base64url")}`;
}

const payloadSchema = z.object({ id: z.string(), exp: z.number() });

/** Set a new password. False if the link is forged, expired or already used. */
export async function resetPassword(
  token: string,
  password: string
): Promise<boolean> {
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return false;

  let contents: z.infer<typeof payloadSchema>;
  try {
    contents = payloadSchema.parse(
      JSON.parse(Buffer.from(payload, "base64url").toString())
    );
  } catch {
    return false;
  }
  if (Date.now() > contents.exp) return false;

  const user = await prisma.user.findUnique({ where: { id: contents.id } });
  if (!user) return false;
  const expected = sign(payload, user.passwordHash);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return false;
  }

  // Matching the old hash too means two clicks at once can't both win.
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, passwordHash: user.passwordHash },
    data: {
      passwordHash: await bcrypt.hash(password, 12),
      // Only someone who reads this inbox could have the link.
      emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    },
  });
  return count === 1;
}

/**
 * Kept in each session, so changing the password signs out every device that
 * used the old one.
 */
export function passwordVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}
