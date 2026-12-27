import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { withOrgAuth } from "@/lib/orgScope";
import { billingActionSchema } from "@/lib/validation";
import { UNVERIFIED_MESSAGE, isOrgVerified } from "@/lib/verification";
import {
  getSubscription,
  isBillingEnabled,
  manageBilling,
  startPlanChange,
} from "@/lib/billing";

export const runtime = "nodejs";

const UNAVAILABLE = "Payments aren't available right now. Please try again later.";

/** GET /api/billing   the plan and subscription, checked with Stripe. */
export const GET = withOrgAuth(async (_req, _ctx, organizationId) => {
  const enabled = isBillingEnabled();
  try {
    const subscription = enabled ? await getSubscription(organizationId) : null;
    const { plan } = await prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { plan: true },
    });
    return ok({ enabled, plan, subscription });
  } catch (err) {
    console.error("[billing] Could not load the subscription", err);
    return fail(UNAVAILABLE, 503);
  }
});

/**
 * POST /api/billing   { action: "choose", plan } or { action: "manage" }
 * Returns the Stripe page to go to.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  const limit = hitAll([
    { key: `billing:${organizationId}`, rule: LIMITS.billingPerOrg },
  ]);
  if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

  const parsed = billingActionSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return fail("Choose a plan.", 400);
  if (!isBillingEnabled()) return fail(UNAVAILABLE, 503);

  try {
    if (parsed.data.action === "manage") {
      const url = await manageBilling(organizationId);
      return url ? ok({ url }) : fail("You don't have a paid plan yet.", 404);
    }
    // Otherwise they'd pay for a plan they can't use yet.
    if (!(await isOrgVerified(organizationId))) {
      return fail(UNVERIFIED_MESSAGE, 403);
    }
    return ok({ url: await startPlanChange(organizationId, parsed.data.plan) });
  } catch (err) {
    console.error("[billing] Stripe request failed", err);
    return fail(UNAVAILABLE, 503);
  }
});
