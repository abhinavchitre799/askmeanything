"use client";

import { Card } from "@/components/admin/ui";
import { useAccount } from "@/components/admin/AccountContext";

/** What the plan includes and how much of it is used. */
export function UsageSummary() {
  const { account } = useAccount();
  if (!account) return null;

  const rows = [
    { label: "Questions this month", ...account.questions },
    { label: "Leads this month", ...account.leads },
    { label: "Pages", ...account.pages },
    { label: "Websites", ...account.websites },
  ];

  return (
    <Card>
      <h2 className="text-lg font-semibold text-gray-900">
        {account.plan} plan
      </h2>
      <dl className="mt-3 grid gap-4 sm:grid-cols-4">
        {rows.map(({ label, used, limit }) => (
          <div key={label}>
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="mt-1 font-semibold text-gray-900">
              {used.toLocaleString()}{" "}
              <span className="font-normal text-gray-500">
                {limit === null
                  ? "(unlimited)"
                  : `of ${limit.toLocaleString()}`}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
