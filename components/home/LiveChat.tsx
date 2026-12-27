"use client";

import { useEffect, useState } from "react";

const findWidget = () =>
  document.querySelector<HTMLElement>("[data-ama-widget]");

/**
 * Our own product on our own site, loaded with the same script customers use.
 * The widget lives outside React, so it's hidden rather than removed when
 * someone moves on to the login page or dashboard.
 */
export function LiveChat({ projectId }: { projectId: string }) {
  useEffect(() => {
    const widget = findWidget();
    if (widget) {
      widget.style.display = "";
    } else if (!document.querySelector('script[src="/widget.js"]')) {
      const script = document.createElement("script");
      script.src = "/widget.js";
      script.dataset.projectId = projectId;
      script.dataset.accentColor = "#ffc46b";
      document.body.appendChild(script);
    }
    return () => {
      const current = findWidget();
      if (current) current.style.display = "none";
    };
  }, [projectId]);

  return null;
}

/** Opens the chat, waiting up to 10 seconds if it's still loading. */
function openChat(triesLeft = 100) {
  const bubble = findWidget()?.shadowRoot?.querySelector<HTMLButtonElement>(
    ".ama-bubble"
  );
  if (bubble) {
    // The bubble is hidden while the chat is open; clicking it would close it.
    if (!bubble.classList.contains("ama-hidden")) bubble.click();
  } else if (triesLeft > 0) setTimeout(() => openChat(triesLeft - 1), 100);
}

/** Opens the chat in the corner. */
export function OpenChatButton({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <button
      type="button"
      className={className}
      disabled={!ready}
      onClick={() => openChat()}
    >
      {children}
    </button>
  );
}
