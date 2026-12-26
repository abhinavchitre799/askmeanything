"use client";

import { useState } from "react";
import { api, Button } from "@/components/admin/ui";
import { useAccount } from "@/components/admin/AccountContext";

/** Asks new customers to confirm their email; nothing works until they do. */
export function VerifyEmailBanner() {
  const { account, refreshAccount } = useAccount();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!account || account.verified) return null;

  async function resend() {
    setSending(true);
    setMessage(null);
    try {
      await api.post("/api/auth/resend-verification");
      setMessage("Sent. Check your inbox and spam folder.");
      await refreshAccount();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't send it.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="status"
      className="mb-6 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="font-semibold">Confirm your email to get started</p>
        <p className="mt-1">
          Open the link we emailed to {account.email}, then come back here.
        </p>
        {message && <p className="mt-1 font-medium">{message}</p>}
      </div>
      <Button
        variant="secondary"
        onClick={resend}
        disabled={sending}
        className="shrink-0"
      >
        {sending ? "Sending…" : "Send it again"}
      </Button>
    </div>
  );
}
