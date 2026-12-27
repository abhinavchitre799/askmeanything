import { NextRequest } from "next/server";
import type Stripe from "stripe";
import { ok, fail } from "@/lib/http";
import { getStripe, isBillingEnabled, syncPlan } from "@/lib/billing";

export const runtime = "nodejs";

/**
 * POST /api/billing/webhook   Stripe calls this when a subscription changes.
 * An error status makes Stripe try again later.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!isBillingEnabled() || !secret) return fail("Not configured", 503);

  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      secret
    );
  } catch {
    return fail("Invalid signature", 400);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const { customer } = event.data.object;
        if (customer) {
          await syncPlan(typeof customer === "string" ? customer : customer.id);
        }
      }
    }
    return ok({ received: true });
  } catch (err) {
    console.error(`[billing] Could not handle ${event.type} ${event.id}`, err);
    return fail("Could not update the plan", 500);
  }
}
