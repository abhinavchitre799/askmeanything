/**
 * Paid plans through Stripe. Stripe hosts the payment and account pages, so
 * card details never reach us, and it is the source of truth: whenever
 * something changes we read the customer's subscriptions and set
 * Organization.plan from them. That makes late, repeated or missed webhooks
 * harmless.
 *
 * `npm run stripe:setup` creates what this relies on in a Stripe account.
 */
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { getAppUrl } from "@/lib/env";

export type PaidPlan = "basic" | "enterprise";

/** Best first, in case a customer somehow has two subscriptions. */
const PAID_PLANS: PaidPlan[] = ["enterprise", "basic"];

/** The price a new subscriber pays, found by this key in Stripe. */
export const lookupKey = (plan: PaidPlan) => `askmeanything_${plan}_monthly`;

/** Marks the customer portal settings made by stripe:setup. */
export const PORTAL_TAG = "askmeanything";

/**
 * Subscriptions that give access. "past_due" is included: Stripe is retrying a
 * failed payment, and moves it to "canceled" or "unpaid" when it gives up.
 */
const LIVE_STATUSES: Stripe.Subscription.Status[] = [
  "active",
  "trialing",
  "past_due",
];

export function isBillingEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_SECRET_KEY must be set.");
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
}

/** Prices carry their plan, so older prices keep working after a change. */
function planOf(subscription: Stripe.Subscription): PaidPlan | null {
  const plan = subscription.items.data[0]?.price.metadata.plan;
  return PAID_PLANS.find((p) => p === plan) ?? null;
}

async function findLiveSubscription(stripe: Stripe, customer: string) {
  const { data } = await stripe.subscriptions.list({
    customer,
    status: "all",
    limit: 100,
  });
  const live = data.filter((s) => LIVE_STATUSES.includes(s.status));
  if (live.length > 1) {
    console.error(`[billing] ${customer} has ${live.length} subscriptions.`);
  }
  for (const plan of PAID_PLANS) {
    const subscription = live.find((s) => planOf(s) === plan);
    if (subscription) return { subscription, plan };
  }
  if (live.length > 0) {
    // Paid for something we don't recognise: don't touch their plan.
    throw new Error(`Subscription ${live[0].id} has a price without a plan.`);
  }
  return null;
}

/**
 * Set the plan from what the customer is paying for in Stripe. Returns their
 * subscription, if any.
 */
export async function syncPlan(customer: string) {
  const stripe = getStripe();
  return prisma.$transaction(
    async (tx) => {
      // One at a time, so an older answer can't overwrite a newer one.
      const orgs = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Organization"
        WHERE "stripeCustomerId" = ${customer} FOR UPDATE
      `;
      if (orgs.length === 0) return null;
      const live = await findLiveSubscription(stripe, customer);
      await tx.organization.update({
        where: { id: orgs[0].id },
        data: { plan: live?.plan ?? "free" },
      });
      return live;
    },
    { maxWait: 10_000, timeout: 20_000 }
  );
}

/** The organization's customer in Stripe, created on first use. */
async function ensureCustomer(
  stripe: Stripe,
  organizationId: string
): Promise<string> {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: organizationId },
    include: { users: { orderBy: { createdAt: "asc" }, take: 1 } },
  });
  if (org.stripeCustomerId) {
    try {
      const existing = await stripe.customers.retrieve(org.stripeCustomerId);
      if (!existing.deleted) return existing.id;
    } catch (err) {
      // Test-mode customers don't exist once live keys are in use.
      if (!isMissing(err)) throw err;
    }
  }
  const created = await stripe.customers.create(
    {
      name: org.name,
      email: org.users[0]?.email,
      metadata: { organizationId },
    },
    // Two clicks at once get the same customer.
    {
      idempotencyKey: `customer:${organizationId}:${org.stripeCustomerId ?? "new"}`,
    }
  );
  await prisma.organization.update({
    where: { id: organizationId },
    data: { stripeCustomerId: created.id },
  });
  return created.id;
}

function isMissing(err: unknown): boolean {
  return (
    err instanceof Stripe.errors.StripeInvalidRequestError &&
    err.code === "resource_missing"
  );
}

async function findPrice(stripe: Stripe, plan: PaidPlan): Promise<string> {
  const { data } = await stripe.prices.list({
    lookup_keys: [lookupKey(plan)],
    active: true,
  });
  if (!data[0]) throw new Error(`No Stripe price for ${plan}: run stripe:setup.`);
  return data[0].id;
}

async function openPortal(
  stripe: Stripe,
  customer: string,
  flow?: Stripe.BillingPortal.SessionCreateParams.FlowData
): Promise<string> {
  const { data } = await stripe.billingPortal.configurations.list({
    active: true,
    limit: 100,
  });
  const configuration = data.find((c) => c.metadata?.app === PORTAL_TAG);
  if (!configuration) {
    throw new Error("No Stripe customer portal settings: run stripe:setup.");
  }
  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration: configuration.id,
    return_url: `${getAppUrl()}/admin/billing`,
    ...(flow && { flow_data: flow }),
  });
  return session.url;
}

/**
 * Where to send someone who picked a plan: the payment page or, if they
 * already subscribe, a page to confirm the switch.
 */
export async function startPlanChange(
  organizationId: string,
  plan: PaidPlan
): Promise<string> {
  const stripe = getStripe();
  const customer = await ensureCustomer(stripe, organizationId);
  const price = await findPrice(stripe, plan);

  const live = await findLiveSubscription(stripe, customer);
  if (live) {
    const canSwitch =
      live.plan !== plan &&
      live.subscription.status !== "past_due" &&
      !live.subscription.cancel_at &&
      !live.subscription.cancel_at_period_end;
    return openPortal(
      stripe,
      customer,
      canSwitch
        ? {
            type: "subscription_update_confirm",
            subscription_update_confirm: {
              subscription: live.subscription.id,
              items: [
                {
                  id: live.subscription.items.data[0].id,
                  price,
                  quantity: 1,
                },
              ],
            },
          }
        : undefined
    );
  }

  // Close earlier payment pages, so nobody pays twice from an old tab.
  const open = await stripe.checkout.sessions.list({
    customer,
    status: "open",
    limit: 100,
  });
  await Promise.all(
    open.data.map((s) => stripe.checkout.sessions.expire(s.id).catch(() => {}))
  );

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: organizationId,
    line_items: [{ price, quantity: 1 }],
    // US dollars only; Stripe would otherwise offer the local currency.
    adaptive_pricing: { enabled: false },
    success_url: `${getAppUrl()}/admin/billing?paid=1`,
    cancel_url: `${getAppUrl()}/admin/billing`,
  });
  if (!session.url) throw new Error("Stripe returned no payment page.");
  return session.url;
}

/** Stripe's page for cards, invoices and cancelling. Null if never a customer. */
export async function manageBilling(
  organizationId: string
): Promise<string | null> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { stripeCustomerId: true },
  });
  if (!org?.stripeCustomerId) return null;
  return openPortal(getStripe(), org.stripeCustomerId);
}

/** The current subscription, for the billing page. Also catches up the plan. */
export async function getSubscription(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { stripeCustomerId: true },
  });
  if (!org?.stripeCustomerId) return null;
  let live: Awaited<ReturnType<typeof syncPlan>>;
  try {
    live = await syncPlan(org.stripeCustomerId);
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
  if (!live) return null;
  const { subscription } = live;
  const periodEnd = subscription.items.data[0]?.current_period_end ?? null;
  const endsAt =
    subscription.cancel_at ??
    (subscription.cancel_at_period_end ? periodEnd : null);
  const toDate = (s: number | null) => s && new Date(s * 1000).toISOString();
  return {
    paymentFailed: subscription.status === "past_due",
    renewsAt: endsAt ? null : toDate(periodEnd),
    endsAt: toDate(endsAt),
  };
}
