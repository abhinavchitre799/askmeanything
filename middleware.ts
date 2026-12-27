import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import NextAuth from "next-auth";
import authConfig from "@/auth.config";

// A lightweight NextAuth instance built only from the edge-safe config (no
// Prisma/bcrypt) — Next.js middleware runs on the Edge runtime, which can't
// load the full auth.ts used by route handlers and server components.
const { auth } = NextAuth(authConfig);

const checkAuth = auth((req) => {
  if (req.auth) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.nextUrl.origin);
  loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(loginUrl);
});

// auth() re-issues the session cookie on every response. If a background fetch
// is still in flight during sign-out, its late response would restore the
// cookie sign-out just cleared. So renew the session on page loads only.
export default async function middleware(req: NextRequest, ev: NextFetchEvent) {
  const res = (await checkAuth(req, ev as never)) as Response;
  if (req.headers.get("sec-fetch-dest") !== "document") {
    res.headers.delete("set-cookie");
  }
  return res;
}

// Explicit allowlist: only these paths run through the check above. Everything
// else (/, /login, /signup, /api/auth/*, /api/chat, widget.js, static assets)
// is never touched by this middleware, by construction.
export const config = {
  matcher: [
    "/admin/:path*",
    "/api/account/:path*",
    "/api/billing", // not /webhook, which Stripe calls
    "/api/websites/:path*",
    "/api/projects/:path*",
    "/api/sources/:path*",
    "/api/crawl/:path*",
    "/api/upload/:path*",
    "/api/admin/:path*",
  ],
};
