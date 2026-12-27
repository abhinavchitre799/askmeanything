"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  api,
  Badge,
  Button,
  Card,
  StatusMessage,
} from "@/components/admin/ui";
import { useSelectedProject } from "@/components/admin/ProjectContext";
import { useAccount } from "@/components/admin/AccountContext";

type CrawlJob = {
  status: string;
  pagesFound: number;
  pagesIndexed: number;
  finishedAt: string | null;
};

type Source = {
  id: string;
  type: "website" | "sitemap" | string;
  url: string;
  title: string | null;
  status: string;
  lastSyncedAt: string | null;
  createdAt: string;
  crawlJobs?: CrawlJob[];
};

export default function ContentPage() {
  const { projectId } = useSelectedProject();
  const { account, refreshAccount } = useAccount();

  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Upload form
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadMsg, setUploadMsg] = useState<{
    kind: "error" | "success";
    text: string;
  } | null>(null);

  // Crawl
  const [crawlMsg, setCrawlMsg] = useState<{
    kind: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [crawlingId, setCrawlingId] = useState<string | null>(null);

  // Two-step confirmation for removing a source, since it also deletes the
  // content that source contributed to the knowledge base.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const pollTimers = useRef<ReturnType<typeof setInterval>[]>([]);

  const loadSources = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = (await api.get(
        `/api/sources?projectId=${encodeURIComponent(projectId)}`
      )) as Source[];
      setSources(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  // Cleanup any polling intervals on unmount.
  useEffect(() => {
    return () => {
      pollTimers.current.forEach((t) => clearInterval(t));
      pollTimers.current = [];
    };
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setUploadMsg(null);
    if (!projectId) return;
    const files = Array.from(fileInputRef.current?.files ?? []);
    if (files.length === 0) {
      setUploadMsg({ kind: "error", text: "Choose a file first." });
      return;
    }

    const added: string[] = [];
    const problems: string[] = [];
    // One at a time: scans and photos take a while to read.
    for (const [i, file] of files.entries()) {
      setUploading(
        files.length > 1 ? `Reading ${i + 1} of ${files.length}…` : "Reading…"
      );
      try {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error("Files can be up to 10 MB.");
        }
        const fd = new FormData();
        fd.append("projectId", projectId);
        fd.append("file", file);
        await api.postForm("/api/upload", fd);
        added.push(file.name);
      } catch (err) {
        const reason = err instanceof Error ? err.message : "Upload failed.";
        problems.push(`${file.name}: ${reason}`);
      }
    }

    if (fileInputRef.current) fileInputRef.current.value = "";
    const summary = added.length > 0 ? [`Added ${added.join(", ")}.`] : [];
    setUploadMsg({
      kind: problems.length > 0 ? "error" : "success",
      text: [...summary, ...problems].join("\n"),
    });
    await loadSources();
    refreshAccount();
    setUploading(null);
  }

  function startPolling() {
    // Poll every 3s for ~30s, then stop.
    const start = Date.now();
    const timer = setInterval(async () => {
      try {
        await loadSources();
      } catch {
        /* ignore transient errors during polling */
      }
      if (Date.now() - start > 30_000) {
        clearInterval(timer);
        pollTimers.current = pollTimers.current.filter((t) => t !== timer);
      }
    }, 3000);
    pollTimers.current.push(timer);
  }

  async function handleDeleteSource(sourceId: string) {
    setCrawlMsg(null);
    setDeletingId(sourceId);
    try {
      await api.del(`/api/sources/${sourceId}`);
      setCrawlMsg({ kind: "info", text: "Source removed." });
      await loadSources();
    } catch (err) {
      setCrawlMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to remove source",
      });
    } finally {
      setDeletingId(null);
      setConfirmingId(null);
    }
  }

  async function handleCrawl(sourceId: string) {
    if (!projectId) return;
    setCrawlMsg(null);
    setCrawlingId(sourceId);
    try {
      await api.post("/api/crawl", { projectId, sourceId });
      setCrawlMsg({
        kind: "info",
        text: "Reading your website again.",
      });
      await loadSources();
      startPolling();
    } catch (err) {
      setCrawlMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to start crawl",
      });
    } finally {
      setCrawlingId(null);
    }
  }

  if (!projectId) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-gray-900">Knowledge base</h1>
        <p className="mt-2 text-sm text-gray-600">
          No website selected. Please{" "}
          <Link href="/admin" className="text-indigo-600 underline">
            add or pick one on the Websites page
          </Link>{" "}
          first.
        </p>
      </Card>
    );
  }

  const isWebsite = (s: Source) => s.type === "website" || s.type === "sitemap";
  // The last one goes with the website itself, on the Websites page.
  const canRemoveWebsites = sources.filter(isWebsite).length > 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Knowledge base</h1>
        <p className="mt-1 text-sm text-gray-600">
          What your chat answers from: your website and any files you add. Visitors
          can be told anything in these files, so leave out private details.
        </p>
      </div>

      <Card>
        <h2 className="mb-4 text-lg font-semibold text-gray-900">
          Add files
        </h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label
              htmlFor="knowledge-files"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              PDF, JPG, PNG, Excel (.xlsx), Word (.docx) or text, up to 10 MB each
            </label>
            <input
              id="knowledge-files"
              multiple
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.xlsx,.xls,.docx,.doc,.txt,.md"
              className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-md file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100"
            />
          </div>
          {uploadMsg && (
            <StatusMessage kind={uploadMsg.kind}>
              <span className="whitespace-pre-line">{uploadMsg.text}</span>
            </StatusMessage>
          )}
          <Button type="submit" disabled={!!uploading || !account?.verified}>
            {uploading ? uploading : "Add to knowledge base"}
          </Button>
        </form>
      </Card>

      {/* Section C — sources list */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Sources</h2>
          <Button variant="secondary" onClick={loadSources} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </Button>
        </div>

        {crawlMsg && (
          <StatusMessage kind={crawlMsg.kind}>{crawlMsg.text}</StatusMessage>
        )}
        {loadError && <StatusMessage kind="error">{loadError}</StatusMessage>}
        {loading && sources.length === 0 && (
          <p className="text-sm text-gray-500">Loading sources…</p>
        )}
        {!loading && !loadError && sources.length === 0 && (
          <p className="text-sm text-gray-500">
            Nothing yet.
          </p>
        )}

        {sources.length > 0 && (
          <Card className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">URL</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Last indexed</th>
                  <th className="px-4 py-3 font-medium">Pages</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sources.map((s) => {
                  const latest = s.crawlJobs?.[0];
                  const crawlable = isWebsite(s);
                  return (
                    <tr key={s.id} className="align-top">
                      <td className="px-4 py-3 text-gray-900">
                        {s.title || (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="max-w-[16rem] px-4 py-3">
                        {s.url ? (
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-indigo-600 hover:underline"
                          >
                            {s.url}
                          </a>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {s.type === "upload" ? "file" : s.type}
                      </td>
                      <td className="px-4 py-3">
                        <Badge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {s.lastSyncedAt
                          ? new Date(s.lastSyncedAt).toLocaleString()
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {latest
                          ? `${latest.pagesIndexed ?? 0}/${
                              latest.pagesFound ?? 0
                            }`
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {crawlable ? (
                            <Button
                              variant="secondary"
                              onClick={() => handleCrawl(s.id)}
                              disabled={crawlingId === s.id}
                            >
                              {crawlingId === s.id
                                ? "Starting…"
                                : "Read again"}
                            </Button>
                          ) : (
                            <span className="text-xs text-gray-400">
                              file
                            </span>
                          )}

                          {confirmingId === s.id ? (
                            <>
                              <Button
                                variant="secondary"
                                onClick={() => handleDeleteSource(s.id)}
                                disabled={deletingId === s.id}
                                className="border-red-300 text-red-700 hover:bg-red-50"
                              >
                                {deletingId === s.id
                                  ? "Removing…"
                                  : "Yes, remove"}
                              </Button>
                              <Button
                                variant="ghost"
                                onClick={() => setConfirmingId(null)}
                                disabled={deletingId === s.id}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            (!crawlable || canRemoveWebsites) && (
                              <Button
                                variant="ghost"
                                onClick={() => setConfirmingId(s.id)}
                                className="text-red-600 hover:bg-red-50"
                              >
                                Remove
                              </Button>
                            )
                          )}
                        </div>
                        {confirmingId === s.id && (
                          <p className="mt-2 text-xs text-red-700">
                            Also deletes the content indexed from this source.
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}
