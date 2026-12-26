"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, Button, StatusMessage } from "@/components/admin/ui";

/**
 * Where the emailed link lands. Confirming takes a click, because mail
 * scanners open links by themselves.
 */
function VerifyEmail() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setState("saving");
    setError(null);
    try {
      await api.post("/api/auth/verify", { token });
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-gray-900">
        Confirm your email
      </h1>
      {state === "done" ? (
        <StatusMessage kind="success">Your email is confirmed.</StatusMessage>
      ) : (
        <>
          <p className="text-sm text-gray-600">
            Click below to finish setting up your account.
          </p>
          <Button
            onClick={confirm}
            disabled={state === "saving" || !token}
            className="w-full"
          >
            {state === "saving" ? "Confirming…" : "Confirm email"}
          </Button>
        </>
      )}
      {(error || !token) && (
        <StatusMessage kind="error">
          {error ?? "This link is incomplete. Open it again from the email."}
        </StatusMessage>
      )}
      {(state === "done" || error) && (
        // A full page load, so the dashboard picks up the change.
        <a
          href="/admin"
          className="block text-center text-sm text-indigo-600 underline"
        >
          Go to your dashboard
        </a>
      )}
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
