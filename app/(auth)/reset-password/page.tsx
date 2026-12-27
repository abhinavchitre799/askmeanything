"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { submitStyle } from "@/components/AuthForms";
import { api, Button, Input, StatusMessage } from "@/components/admin/ui";

/** Where the emailed link lands. */
function ResetPassword() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState<string | null>(
    token ? null : "This link is incomplete. Open it again from the email."
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("saving");
    try {
      await api.post("/api/auth/reset-password", { token, password });
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-gray-900">
        Choose a new password
      </h1>
      {state === "done" ? (
        <>
          <StatusMessage kind="success">
            Your password is changed, and every device is signed out.
          </StatusMessage>
          <Link
            href="/login"
            className="block text-center text-sm text-gray-600 underline"
          >
            Sign in
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              New password
            </label>
            <Input
              id="new-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
            <p className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
          </div>
          {error && <StatusMessage kind="error">{error}</StatusMessage>}
          <Button
            type="submit"
            disabled={state === "saving" || !token}
            className={submitStyle}
          >
            {state === "saving" ? "Saving…" : "Save new password"}
          </Button>
          {error && (
            <Link
              href="/forgot-password"
              className="block text-center text-sm text-gray-600 underline"
            >
              Get a new link
            </Link>
          )}
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
