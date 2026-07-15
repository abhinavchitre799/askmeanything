import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import authConfig from "@/auth.config";

// A lightweight NextAuth instance built only from the edge-safe config (no
// Prisma/bcrypt) — Next.js middleware runs on the Edge runtime, which can't
// load the full auth.ts used by route handlers and server components.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  if (req.auth) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.nextUrl.origin);
  loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(loginUrl);
});

// Explicit allowlist: only these paths run through the check above. Everything
// else (/, /login, /signup, /api/auth/*, /api/chat, widget.js, static assets)
// is never touched by this middleware, by construction.
export const config = {
  matcher: [
    "/admin/:path*",
    "/api/projects/:path*",
    "/api/sources/:path*",
    "/api/crawl/:path*",
    "/api/upload/:path*",
    "/api/admin/:path*",
  ],
};
