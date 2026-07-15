import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe subset of the NextAuth config (used by middleware). Must not
 * import Prisma or bcryptjs — the middleware runtime can't run either.
 *
 * middleware.ts wraps `auth()` with its own callback (checking `req.auth`
 * directly) rather than the declarative `callbacks.authorized` mechanism, so
 * that logic isn't duplicated here.
 */
export default {
  pages: {
    signIn: "/login",
  },
  providers: [],
} satisfies NextAuthConfig;
