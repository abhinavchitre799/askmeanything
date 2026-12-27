import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      organizationId: string;
    } & DefaultSession["user"];
  }

  interface User {
    organizationId: string;
    passwordVersion: string;
  }
}

// "next-auth/jwt" only re-exports JWT from "@auth/core/jwt" (`export * from
// "@auth/core/jwt"`), so augmenting it doesn't merge with the interface's
// actual declaration site — augment @auth/core/jwt directly instead.
declare module "@auth/core/jwt" {
  interface JWT {
    organizationId: string;
    passwordVersion: string;
  }
}
