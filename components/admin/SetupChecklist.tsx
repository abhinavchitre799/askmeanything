"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, Button, Card, StatusMessage } from "@/components/admin/ui";
import { EmbedSnippet } from "@/components/admin/EmbedSnippet";

type Status = {
  projectId: string;
  name: string;
  hasAi: boolean;
  aiSource: "project" | "environment" | null;
  hasSource: boolean;
  sourceCount: number;
  hasIndexedContent: boolean;
  chunkCount: number;
  widgetUsed: boolean;
  conversationCount: number;
  lastCrawl: {
    status: string;
    pagesFound: number;
    pagesIndexed: number;
    errorMessage: string | null;
  } | null;
};

function Step({
  done,
  title,
  children,
}: {
  done: boolean;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          done
            ? "bg-green-100 text-green-700 ring-1 ring-green-300"
            : "bg-gray-100 text-gray-400 ring-1 ring-gray-300"
        }`}
      >
        {done ? "✓" : ""}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`text-sm font-medium ${
            done ? "text-gray-500 line-through" : "text-gray-900"
          }`}
        >
          {title}
          <span className="sr-only">{done ? " (done)" : " (to do)"}</span>
        </p>
        {!done && children && (
          <div className="mt-1 text-sm text-gray-600">{children}</div>
        )}
      </div>
    </li>
  );
}

/**
 * Onboarding checklist for the active project. Replaces the bare "No projects
 * yet" dead end with the actual remaining steps, and reveals the embed snippet
 * once the project has indexed content worth answering from.
 */
export function SetupChecklist({ projectId }: { projectId: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus((await api.get(`/api/projects/${projectId}/status`)) as Status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load status");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !status) {
    return (
      <Card>
        <p className="text-sm text-gray-500">Checking setup…</p>
      </Card>
    );
  }
  if (error) {
    return <StatusMessage kind="error">{error}</StatusMessage>;
  }
  if (!status) return null;

  const steps = [status.hasAi, status.hasSource, status.hasIndexedContent];
  const doneCount = steps.filter(Boolean).length;
  const allDone = doneCount === steps.length;
  const crawling =
    status.lastCrawl?.status === "running" ||
    status.lastCrawl?.status === "queued";

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {allDone ? "Setup complete" : "Finish setting up"}
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {allDone
                ? `“${status.name}” is ready to answer questions.`
                : `Step ${doneCount + 1} of ${steps.length} for “${status.name}”.`}
            </p>
          </div>
          <Button variant="secondary" onClick={load} disabled={loading}>
            {loading ? "Checking…" : "Re-check"}
          </Button>
        </div>

        <ol className="mt-4 space-y-3">
          <Step done={status.hasAi} title="Connect an AI provider">
            Add an API key under{" "}
            <Link
              href="/admin/sources"
              className="text-indigo-600 underline"
            >
              Sources
            </Link>
            , then use <strong>Test connection</strong> to confirm it works.
          </Step>

          <Step done={status.hasSource} title="Add a website or document">
            Point it at your site, a sitemap, or upload a PDF on the{" "}
            <Link href="/admin/sources" className="text-indigo-600 underline">
              Sources
            </Link>{" "}
            page.
          </Step>

          <Step done={status.hasIndexedContent} title="Index your content">
            {crawling ? (
              <>
                Crawling now — {status.lastCrawl?.pagesIndexed ?? 0} of{" "}
                {status.lastCrawl?.pagesFound ?? 0} pages indexed.
              </>
            ) : status.lastCrawl?.status === "failed" ? (
              <>
                The last crawl failed
                {status.lastCrawl.errorMessage
                  ? `: ${status.lastCrawl.errorMessage}`
                  : "."}{" "}
                Try again from Sources.
              </>
            ) : (
              <>
                Press <strong>Crawl / Re-index</strong> on a source to build the
                knowledge base.
              </>
            )}
          </Step>
        </ol>

        {status.hasIndexedContent && (
          <p className="mt-4 text-sm text-gray-600">
            <strong>{status.chunkCount.toLocaleString()}</strong> chunks indexed
            ·{" "}
            {status.widgetUsed ? (
              <>
                <strong>{status.conversationCount.toLocaleString()}</strong>{" "}
                conversations so far
              </>
            ) : (
              "no visitor questions yet"
            )}
            {status.aiSource === "environment" && (
              <> · using the server&apos;s fallback AI key, not a project key</>
            )}
          </p>
        )}
      </Card>

      {status.hasIndexedContent && <EmbedSnippet projectId={projectId} />}
    </div>
  );
}
