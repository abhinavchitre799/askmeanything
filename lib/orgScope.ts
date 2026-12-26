import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { auth } from "@/auth";
import { fail } from "@/lib/http";

/** Returns the signed-in user's organization id, or null if unauthenticated. */
export async function getSessionOrg(): Promise<string | null> {
  const session = await auth();
  return session?.user?.organizationId ?? null;
}

/**
 * Loads a project only if it belongs to the given organization — scoped in
 * the query itself (not fetch-then-compare), so a mismatch and a missing
 * project are indistinguishable to the caller. Returns null on either, so
 * callers can return a uniform 404 without leaking cross-org existence.
 */
export async function assertProjectInOrg(
  prisma: PrismaClient,
  projectId: string,
  organizationId: string
) {
  return prisma.project.findFirst({ where: { id: projectId, organizationId } });
}

/** What Next passes a route handler: dynamic params arrive as a promise. */
type NextRouteContext = { params: Promise<Record<string, string>> };

type RouteHandler<Ctx> = (
  req: NextRequest,
  ctx: Ctx,
  organizationId: string
) => Promise<Response>;

/**
 * Wraps a management API route handler so it only runs for a signed-in user,
 * passing their organizationId through. Every route under app/api/projects,
 * sources, crawl, upload, and admin/* needs this same check — centralized
 * here instead of repeated per handler.
 */
export function withOrgAuth<Ctx = unknown>(handler: RouteHandler<Ctx>) {
  return async (req: NextRequest, ctx: NextRouteContext) => {
    const organizationId = await getSessionOrg();
    if (!organizationId) return fail("Unauthorized", 401);
    return handler(req, { params: await ctx.params } as Ctx, organizationId);
  };
}
