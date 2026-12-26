"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, Button, Card, StatusMessage } from "@/components/admin/ui";
import { isUsedUp, useAccount } from "@/components/admin/AccountContext";
import { EmbedSnippet } from "@/components/admin/EmbedSnippet";
import { TestChat } from "@/components/admin/TestChat";

const POLL_MS = 2000;

type Status = {
  state: "reading" | "ready" | "failed";
  canInstall: boolean;
  thinContent: boolean;
  sourceId: string | null;
  pagesFound: number;
  pagesIndexed: number;
  error: string | null;
};

/**
 * Takes a new website from "being read" to "here's your code", or explains
 * what went wrong and offers to try again.
 */
export function WebsiteSetup({
  projectId,
  name,
}: {
  projectId: string;
  name: string;
}) {
  const { account, refreshAccount } = useAccount();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await api.get(`/api/projects/${projectId}/status`));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load the status");
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const reading = status?.state === "reading";
  useEffect(() => {
    if (!reading) {
      refreshAccount(); // pages used changes when reading ends
      return;
    }
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [reading, load, refreshAccount]);

  async function readAgain() {
    setStarting(true);
    try {
      await api.post("/api/crawl", { projectId, sourceId: status?.sourceId });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start");
    } finally {
      setStarting(false);
    }
  }

  const retry = status?.sourceId && (
    <Button variant="secondary" onClick={readAgain} disabled={starting}>
      {starting ? "Starting…" : "Try again"}
    </Button>
  );

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-lg font-semibold text-gray-900">{name}</h2>
        <div className="mt-3 space-y-3 text-sm text-gray-700" aria-live="polite">
          {error && <StatusMessage kind="error">{error}</StatusMessage>}
          {!status && !error && <p>Loading…</p>}

          {status?.state === "reading" && (
            <>
              <p className="font-medium text-gray-900">
                {status.pagesFound === 0
                  ? "Opening your website…"
                  : `Reading your website: ${status.pagesIndexed} of ${status.pagesFound} pages`}
              </p>
              <progress
                className="h-2 w-full accent-indigo-600"
                aria-label="Pages read"
                max={status.pagesFound || undefined}
                value={status.pagesFound ? status.pagesIndexed : undefined}
              />
              <p>
                {status.canInstall
                  ? "Your chat keeps working while we update it."
                  : "This usually takes a few minutes. You can leave this page and come back."}
              </p>
            </>
          )}

          {status?.state === "failed" && (
            <>
              <StatusMessage kind="error">
                {status.error ?? "We haven't read any content for this website."}
              </StatusMessage>
              <p>
                You can also{" "}
                <Link href="/admin/sources" className="text-indigo-600 underline">
                  upload documents
                </Link>{" "}
                for the chat to answer from.
              </p>
              {retry}
            </>
          )}

          {status?.state === "ready" && (
            <>
              {status.error ? (
                <>
                  <StatusMessage kind="error">
                    {status.error} Your chat is still answering from what it
                    already has.
                  </StatusMessage>
                  {retry}
                </>
              ) : account && isUsedUp(account.questions) ? (
                <StatusMessage kind="error">
                  You&apos;ve used all of this month&apos;s questions, so your
                  chat is telling visitors it isn&apos;t available. It starts
                  answering again at the beginning of next month.
                </StatusMessage>
              ) : (
                <StatusMessage kind="success">
                  Your chat is ready. Try it below, then copy the code onto your
                  website.
                </StatusMessage>
              )}
              {status.thinContent && (
                <>
                  <StatusMessage kind="info">
                    We found very little text on your website, so the chat
                    won&apos;t be able to answer much. This can happen when a
                    site is built with JavaScript.{" "}
                    <Link href="/admin/sources" className="underline">
                      Upload documents
                    </Link>{" "}
                    to teach it more, or add text to your site and try again.
                  </StatusMessage>
                  {!status.error && retry}
                </>
              )}
              {account && isUsedUp(account.pages) && (
                <StatusMessage kind="info">
                  You&apos;ve reached the {account.pages.limit?.toLocaleString()}{" "}
                  pages your plan includes, so some pages may not have been
                  read.
                </StatusMessage>
              )}
            </>
          )}
        </div>
      </Card>

      {status?.canInstall && (
        <div className="grid gap-6 lg:grid-cols-2">
          <EmbedSnippet projectId={projectId} />
          <TestChat key={projectId} projectId={projectId} />
        </div>
      )}
    </div>
  );
}
