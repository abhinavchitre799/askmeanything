"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Card, Input } from "@/components/admin/ui";

/**
 * Shows the copy-paste <script> tag that installs the widget on a customer's
 * site. The origin is read from the browser rather than from APP_URL so the
 * snippet always points at the host the admin is actually being served from —
 * which is the same origin the widget derives its API base from (see
 * widget/entry.ts), so the two can never disagree.
 */
export function EmbedSnippet({ projectId }: { projectId: string }) {
  const [origin, setOrigin] = useState("");
  const [accent, setAccent] = useState("#4f46e5");
  const [copied, setCopied] = useState(false);

  // window is unavailable during SSR, so read the origin after mount.
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const snippet = useMemo(() => {
    const base = origin || "https://your-domain.com";
    return [
      "<script",
      `  src="${base}/widget.js"`,
      `  data-project-id="${projectId}"`,
      `  data-accent-color="${accent}"></script>`,
    ].join("\n");
  }, [origin, projectId, accent]);

  // Reset the "Copied" confirmation whenever the snippet changes under it.
  useEffect(() => {
    setCopied(false);
  }, [snippet]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    } catch {
      // Clipboard API needs a secure context; the textarea is selectable, so
      // manual copy still works. Surface nothing rather than a scary error.
      setCopied(false);
    }
  }

  const isLocal = origin.includes("localhost") || origin.includes("127.0.0.1");

  return (
    <Card>
      <h2 className="text-lg font-semibold text-gray-900">
        Install on your website
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        Paste this just before the closing <code>&lt;/body&gt;</code> tag on
        every page where you want the chat bubble to appear.
      </p>

      <div className="mt-4">
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Embed code
        </label>
        <textarea
          readOnly
          rows={4}
          value={snippet}
          onFocus={(e) => e.currentTarget.select()}
          className="block w-full rounded-md border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-xs text-gray-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Button onClick={copy}>{copied ? "Copied ✓" : "Copy code"}</Button>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Bubble colour
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              aria-label="Bubble colour"
              className="h-9 w-10 cursor-pointer rounded border border-gray-300 bg-white p-1"
            />
            <Input
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              className="w-28 font-mono"
            />
          </div>
        </div>
      </div>

      {isLocal && (
        <p className="mt-3 text-xs text-amber-700">
          You&apos;re on <code>{origin}</code>, so this snippet only works on
          this machine. Re-copy it once the app is deployed to a public domain.
        </p>
      )}
    </Card>
  );
}
