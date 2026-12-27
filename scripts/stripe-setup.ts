/**
 * Create the products, prices, customer portal settings and webhook that
 * lib/billing.ts relies on. Safe to run again: it only adds what's missing.
 *
 *   STRIPE_SECRET_KEY=sk_test_… npm run stripe:setup -- https://your-app.example
 */
import type Stripe from "stripe";
import { PORTAL_TAG, getStripe, lookupKey } from "../lib/billing";
import { PLANS } from "../lib/usage";

const EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
];

async function ensurePrice(stripe: Stripe, plan: "basic" | "enterprise") {
  const amount = PLANS[plan].price * 100;
  const key = lookupKey(plan);
  const { data } = await stripe.prices.list({ lookup_keys: [key], active: true });
  const existing = data[0];
  if (existing?.unit_amount === amount) {
    console.log(`${PLANS[plan].name}: already set up`);
    return existing;
  }
  const product =
    (existing?.product as string | undefined) ??
    (await stripe.products.create({ name: `AskMeAnything ${PLANS[plan].name}` }))
      .id;
  console.log(`${PLANS[plan].name}: creating a $${PLANS[plan].price} price`);
  return stripe.prices.create({
    product,
    currency: "usd",
    unit_amount: amount,
    recurring: { interval: "month" },
    lookup_key: key,
    transfer_lookup_key: true, // current subscribers keep their old price
    metadata: { plan },
  });
}

async function main() {
  const appUrl = process.argv[2]?.replace(/\/+$/, "");
  if (!appUrl || !/^https?:\/\//.test(appUrl)) {
    throw new Error("Add the app's address, like https://app.example.com");
  }
  const stripe = getStripe();
  const prices = [
    await ensurePrice(stripe, "basic"),
    await ensurePrice(stripe, "enterprise"),
  ];

  const portal: Stripe.BillingPortal.ConfigurationCreateParams = {
    metadata: { app: PORTAL_TAG },
    default_return_url: `${appUrl}/admin/billing`,
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        // Charge the difference now rather than on the next invoice.
        proration_behavior: "always_invoice",
        products: prices.map((price) => ({
          product: price.product as string,
          prices: [price.id],
        })),
      },
    },
  };
  const configurations = await stripe.billingPortal.configurations.list({
    active: true,
    limit: 100,
  });
  const current = configurations.data.find((c) => c.metadata?.app === PORTAL_TAG);
  if (current) {
    await stripe.billingPortal.configurations.update(current.id, portal);
  } else {
    await stripe.billingPortal.configurations.create(portal);
  }
  console.log("Customer portal: ready");

  if (new URL(appUrl).hostname === "localhost") {
    console.log("Webhook: skipped, because Stripe can't reach localhost.");
    return;
  }
  const url = `${appUrl}/api/billing/webhook`;
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  if (endpoints.data.some((e) => e.url === url)) {
    console.log("Webhook: already set up. Its secret is in the Stripe dashboard.");
    return;
  }
  const endpoint = await stripe.webhookEndpoints.create({
    url,
    enabled_events: EVENTS,
  });
  console.log("Webhook: created. Add this to the server's settings, and keep it private:");
  console.log(`STRIPE_WEBHOOK_SECRET=${endpoint.secret}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
