"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAccount } from "@/components/admin/AccountContext";
import { UsageSummary } from "@/components/admin/UsageSummary";
import { api, Button, Card, StatusMessage } from "@/components/admin/ui";

type PlanKey = "free" | "basic" | "enterprise";

interface Billing {
  enabled: boolean;
  plan: PlanKey;
  subscription: {
    paymentFailed: boolean;
    renewsAt: string | null;
    endsAt: string | null;
  } | null;
}

const PLANS: { key: PlanKey; name: string; price: number; includes: string }[] = [
  {
    key: "free",
    name: "Free",
    price: 0,
    includes: "10 questions and 3 leads a month, 1 website, 50 pages",
  },
  {
    key: "basic",
    name: "Basic",
    price: 20,
    includes: "2,000 questions a month, unlimited leads, 3 websites, 1,000 pages",
  },
  {
    key: "enterprise",
    name: "Enterprise",
    price: 100,
    includes:
      "Unlimited questions (fair use 25,000 a month), leads and websites, 10,000 pages",
  },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" });

function BillingPage() {
  const paid = useSearchParams().get("paid") === "1";
  const { refreshAccount } = useAccount();
  const [billing, setBilling] = useState<Billing | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBilling(await api.get("/api/billing"));
      await refreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }, [refreshAccount]);

  // Also when the browser's Back button restores this page from Stripe.
  useEffect(() => {
    load();
    const restore = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setLeaving(false);
      load();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [load]);

  async function goToStripe(body: object) {
    setLeaving(true);
    setError(null);
    try {
      const { url } = await api.post("/api/billing", body);
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLeaving(false);
    }
  }

  const subscription = billing?.subscription;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
      {error && <StatusMessage kind="error">{error}</StatusMessage>}
      {paid && billing && billing.plan !== "free" && (
        <StatusMessage kind="success">
          Thank you. Your new plan is ready to use.
        </StatusMessage>
      )}
      {paid && billing?.plan === "free" && (
        <StatusMessage kind="info">
          Your payment is still being confirmed. Refresh this page in a minute.
        </StatusMessage>
      )}
      {subscription?.paymentFailed && (
        <StatusMessage kind="error">
          Your last payment didn&apos;t go through. Update your card to keep
          your plan.
        </StatusMessage>
      )}

      <UsageSummary />

      {billing && (
        <Card>
          <h2 className="text-lg font-semibold text-gray-900">Plans</h2>
          <ul className="mt-3 divide-y divide-gray-200">
            {PLANS.map((plan) => (
              <li
                key={plan.key}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    {plan.name}, ${plan.price} a month
                  </p>
                  <p className="mt-0.5 text-sm text-gray-600">{plan.includes}</p>
                </div>
                {plan.key === billing.plan ? (
                  <span className="text-sm font-medium text-gray-700">
                    Your plan
                  </span>
                ) : (
                  billing.enabled &&
                  plan.key !== "free" && (
                    <Button
                      disabled={leaving}
                      onClick={() =>
                        goToStripe({ action: "choose", plan: plan.key })
                      }
                    >
                      {billing.plan === "free" ? "Choose" : "Switch to"}{" "}
                      {plan.name}
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
          {!billing.enabled && (
            <p className="text-sm text-gray-600">
              Paid plans aren&apos;t available yet.
            </p>
          )}
          {subscription && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
              <p className="text-sm text-gray-600">
                {subscription.endsAt
                  ? `Your plan ends on ${formatDate(subscription.endsAt)}.`
                  : subscription.renewsAt &&
                    `Renews on ${formatDate(subscription.renewsAt)}.`}
              </p>
              <Button
                variant="secondary"
                disabled={leaving}
                onClick={() => goToStripe({ action: "manage" })}
              >
                Card, invoices or cancel
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <BillingPage />
    </Suspense>
  );
}
