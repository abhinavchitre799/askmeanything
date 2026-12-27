"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/admin/ui";

/** The real widget, running in a frame just as it would on a website. */
export function TestChat({ projectId }: { projectId: string }) {
  const [page, setPage] = useState<string | null>(null);

  // window is unavailable during SSR, so build the page after mount.
  useEffect(() => {
    // The widget is on the page by the time it has loaded; open it.
    const open =
      "document.querySelector('[data-ama-widget]')?.shadowRoot.querySelector('.ama-bubble').click()";
    setPage(
      `<!doctype html><html><body onload="${open}"><script src="${window.location.origin}/widget.js" data-project-id="${projectId}"></script></body></html>`
    );
  }, [projectId]);

  return (
    <Card>
      <h2 className="text-lg font-semibold text-gray-900">Try it</h2>
      <p className="mt-1 text-sm text-gray-600">
        Ask what a visitor might ask. Questions and leads from here count
        towards your monthly totals.
      </p>
      {page && (
        <iframe
          title="Test chat"
          srcDoc={page}
          className="mt-4 h-96 w-full rounded-md border border-gray-200"
        />
      )}
    </Card>
  );
}
