import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import authConfig from "./auth.config";
import { prisma } from "@/lib/prisma";
import { passwordVersion } from "@/lib/passwordReset";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";

/** Surfaces to the login page as result.code === "rate_limited". */
class TooManyLogins extends CredentialsSignin {
  code = "rate_limited";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      async authorize(credentials, request) {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : null;
        const password =
          typeof credentials?.password === "string"
            ? credentials.password
            : null;
        if (!email || !password) return null;

        const ip = clientIp(request);
        const limit = hitAll([
          { key: `login:${ip}:${email}`, rule: LIMITS.loginPerIpAndEmail },
          { key: `login:ip:${ip}`, rule: LIMITS.loginPerIp },
          { key: `login:email:${email}`, rule: LIMITS.loginPerEmail },
        ]);
        if (!limit.allowed) throw new TooManyLogins();

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          organizationId: user.organizationId,
          passwordVersion: passwordVersion(user.passwordHash),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.organizationId = user.organizationId;
        token.passwordVersion = user.passwordVersion;
        return token;
      }
      // Ends sessions from before a password change, or of a deleted user.
      const current = await prisma.user.findUnique({
        where: { id: token.sub ?? "" },
        select: { passwordHash: true },
      });
      return current &&
        token.passwordVersion === passwordVersion(current.passwordHash)
        ? token
        : null;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub as string;
        session.user.organizationId = token.organizationId;
      }
      return session;
    },
  },
});
