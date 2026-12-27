import { NextResponse } from "next/server";

/** Standard JSON success response. */
export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

/**
 * CORS headers for the cross-origin widget. "*" is safe: no cookies are used,
 * and the routes reject sites a project doesn't allow with a readable error.
 */
export function withCors<T extends NextResponse>(res: T): T {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

/** 429 response for a tripped rate limit. */
export function tooManyRequests(retryAfterSec: number) {
  const res = fail("Too many requests. Please wait a moment and try again.", 429);
  res.headers.set("Retry-After", String(retryAfterSec));
  return res;
}

/** Standard JSON error response. Never leaks secrets or raw internals. */
export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Wrap a route handler so thrown errors become safe 500s with logging,
 * instead of leaking stack traces to clients.
 */
export function safeMessage(err: unknown): string {
  if (err instanceof Error && err.name.startsWith("PrismaClient")) {
    // Database errors describe queries and schema; log them, don't return them.
    console.error(err);
    return "Something went wrong. Please try again.";
  }
  if (err instanceof Error) return err.message;
  return "Unexpected error";
}
