"use client";

import { useState } from "react";
import Link from "next/link";
import { submitStyle } from "@/components/AuthForms";
import { api, Button, Input, StatusMessage } from "@/components/admin/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("sending");
    try {
      await api.post("/api/auth/forgot-password", { email });
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-gray-900">
        Reset your password
      </h1>
      {state === "sent" ? (
        <StatusMessage kind="success">
          If there&apos;s an account for {email}, we&apos;ve emailed it a link.
          It works for one hour. Check your spam folder if you don&apos;t see it.
        </StatusMessage>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="forgot-email"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Email
            </label>
            <Input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          {error && <StatusMessage kind="error">{error}</StatusMessage>}
          <Button
            type="submit"
            disabled={state === "sending"}
            className={submitStyle}
          >
            {state === "sending" ? "Sending…" : "Email me a link"}
          </Button>
        </form>
      )}
      <Link
        href="/login"
        className="block text-center text-sm text-gray-600 underline"
      >
        Back to sign in
      </Link>
    </div>
  );
}
