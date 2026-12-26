/**
 * Loads pages in a headless browser, for sites that build their content with
 * JavaScript.
 *
 * These pages run untrusted code on our server, so the browser gets no network
 * of its own: every request is answered by us through safeFetch (which refuses
 * private addresses), and it can't look up or connect to anything itself. It
 * isn't given our environment variables either.
 */
import type { Browser, BrowserContext, Page, Route } from "playwright-core";
import { safeFetch } from "@/lib/safeFetch";

const LAUNCH_TIMEOUT_MS = 30_000;
const PAGE_TIMEOUT_MS = 20_000;
const SETTLE_MS = 6_000;
/** Whatever a page does, we stop and shut the browser down after this. */
const RENDER_DEADLINE_MS = 35_000;
const REQUEST_TIMEOUT_MS = 10_000;

const MAX_REQUESTS_PER_PAGE = 150;
const MAX_PARALLEL_REQUESTS = 6;
const MAX_BYTES_PER_PAGE = 15_000_000;
const MAX_BYTES_PER_REQUEST = 5_000_000;
const MAX_HTML_CHARS = 2_000_000;

const NEEDED = new Set(["document", "script", "xhr", "fetch"]);

const BROWSER_ARGS = [
  // No network: names don't resolve, and the only proxy doesn't exist.
  "--host-resolver-rules=MAP * ~NOTFOUND",
  "--proxy-server=http://127.0.0.1:9",
  "--proxy-bypass-list=<-loopback>", // don't exempt localhost
  // WebRTC ignores the proxy by default. Chrome and the headless-only build
  // each have their own name for this switch.
  "--webrtc-ip-handling-policy=disable_non_proxied_udp",
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
  // Keep memory down.
  "--js-flags=--max-old-space-size=256",
  "--renderer-process-limit=1",
  "--disk-cache-size=1",
];

async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  const options = { args: BROWSER_ARGS, timeout: LAUNCH_TIMEOUT_MS };

  if (process.platform !== "linux") {
    // Development: use the installed Google Chrome.
    return chromium.launch({
      ...options,
      channel: "chrome",
      chromiumSandbox: true,
      env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" },
    });
  }

  // Servers rarely have a browser or its libraries, so bring our own. This
  // variable makes the package unpack the libraries too, not just the browser.
  process.env.AWS_LAMBDA_JS_RUNTIME ??= "nodejs22.x";
  const bundled = (await import("@sparticuz/chromium")).default;
  return chromium.launch({
    ...options,
    // The package's own flags are left out: they turn off web security.
    executablePath: await bundled.executablePath(),
    env: {
      PATH: process.env.PATH ?? "",
      HOME: "/tmp",
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? "",
      FONTCONFIG_PATH: process.env.FONTCONFIG_PATH ?? "",
    },
  });
}

/**
 * Answers one page's requests, within a budget for the whole page. Calls
 * onExhausted once that is used up.
 */
function createRequestHandler(onExhausted: () => void) {
  let requests = 0;
  let bytesLeft = MAX_BYTES_PER_PAGE;
  let active = 0;
  const waiting: Array<() => void> = [];

  async function answer(route: Route): Promise<void> {
    const request = route.request();
    if (bytesLeft <= 0) throw new Error("This page is too large.");
    const res = await safeFetch(request.url(), {
      timeoutMs: REQUEST_TIMEOUT_MS,
      method: request.method(),
      headers: request.headers(),
      body: request.postDataBuffer() ?? undefined,
      maxRedirects: 5,
      maxBytes: Math.min(MAX_BYTES_PER_REQUEST, bytesLeft),
    });
    const body = Buffer.from(await res.arrayBuffer());
    bytesLeft -= body.length;
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body,
    });
  }

  return async (route: Route): Promise<void> => {
    try {
      const type = route.request().resourceType();
      if (++requests > MAX_REQUESTS_PER_PAGE) {
        onExhausted();
        throw new Error("This page makes too many requests.");
      }
      if (type === "stylesheet") {
        // Not needed for text, but some apps refuse to start if one fails.
        return await route.fulfill({
          contentType: "text/css",
          headers: { "access-control-allow-origin": "*" },
          body: "",
        });
      }
      if (!NEEDED.has(type)) return await route.abort();

      if (active >= MAX_PARALLEL_REQUESTS) {
        await new Promise<void>((resolve) => waiting.push(resolve));
      }
      active++;
      try {
        await answer(route);
      } finally {
        active--;
        waiting.shift()?.();
      }
    } catch {
      // Blocked, failed or page closed. "aborted" makes a failed navigation
      // stay on the current page instead of showing a browser error page.
      await route.abort("aborted").catch(() => {});
    }
  };
}

// A browser needs a lot of memory, so only one runs at a time.
let lastInLine: Promise<void> = Promise.resolve();
let crawlsWaiting = 0;

/** Wait for our turn. Returns the function that ends it. */
async function takeTurn(): Promise<() => void> {
  const previous = lastInLine;
  let endTurn!: () => void;
  lastInLine = new Promise((resolve) => (endTurn = resolve));
  crawlsWaiting++;
  await previous;
  crawlsWaiting--;
  return endTurn;
}

/**
 * Renders one crawl's pages. The browser opens on first use and is reused, but
 * is given up after each page if another crawl is waiting for its turn.
 */
export class PageRenderer {
  private browser: Browser | null = null;
  private endTurn: (() => void) | null = null;
  private broken = false;

  /** The page's HTML once it has settled, or null if it can't be rendered. */
  async render(url: string): Promise<string | null> {
    if (this.broken) return null;
    this.endTurn ??= await takeTurn();

    if (!this.browser?.isConnected()) {
      try {
        this.browser = await launch();
      } catch (err) {
        console.error("[renderer] Could not start a browser", err);
        this.broken = true;
        await this.close();
        return null;
      }
    }

    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<"late">((resolve) => {
      timer = setTimeout(() => resolve("late"), RENDER_DEADLINE_MS);
    });
    const html = await Promise.race([
      this.load(this.browser, url).catch(() => null),
      deadline,
    ]);
    clearTimeout(timer);

    if (html === "late" || crawlsWaiting > 0) await this.close();
    return html === "late" ? null : html;
  }

  /** Load a page in a fresh context, so pages can't affect each other. */
  private async load(browser: Browser, url: string): Promise<string> {
    const context = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    try {
      const page = await context.newPage();
      let stopWaiting!: () => void;
      const exhausted = new Promise<void>((resolve) => (stopWaiting = resolve));
      await lockDown(context, page, stopWaiting);
      await page
        .goto(url, { waitUntil: "domcontentloaded", timeout: PAGE_TIMEOUT_MS })
        .catch(() => {}); // slow pages may still have something to read
      const settled = page
        .waitForLoadState("networkidle", { timeout: SETTLE_MS })
        .catch(() => {}); // busy pages never go idle; use what's there
      await Promise.race([settled, exhausted]);
      return (await page.content()).slice(0, MAX_HTML_CHARS);
    } finally {
      await context.close().catch(() => {});
    }
  }

  async close(): Promise<void> {
    const { browser, endTurn } = this;
    this.browser = this.endTurn = null;
    await browser?.close().catch(() => {});
    endTurn?.();
  }
}

/** Set on the context, not the page, so popups are covered as well. */
async function lockDown(
  context: BrowserContext,
  page: Page,
  onExhausted: () => void
): Promise<void> {
  context.on("page", (popup) => {
    if (popup !== page) void popup.close().catch(() => {});
  });
  await context.routeWebSocket(/.*/, (socket) => void socket.close());
  await context.route("**/*", createRequestHandler(onExhausted));
}
