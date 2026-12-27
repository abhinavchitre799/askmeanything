/**
 * Website / sitemap crawler.
 *
 * Finds same-domain pages (from the sitemap or by following links),
 * extracts readable text with cheerio, and ingests each page as a Document.
 * Pages built with JavaScript are loaded in a browser (lib/renderer.ts).
 */

import * as cheerio from "cheerio";
import { prisma } from "@/lib/prisma";
import { getLiveCrawlMaxPages, isJavaScriptRenderingEnabled } from "@/lib/env";
import { ingestText } from "@/lib/documents";
import { safeMessage } from "@/lib/http";
import { PageRenderer } from "@/lib/renderer";
import { safeFetch } from "@/lib/safeFetch";
import { PAGES_USED_UP, getPlan, hasRoomForPage } from "@/lib/usage";

export interface RunCrawlArgs {
  projectId: string;
  sourceId: string;
  jobId: string;
}

const REQUEST_TIMEOUT_MS = 15_000;
const USER_AGENT = "AskMeAnythingBot/1.0 (+crawler)";

/** Extensions we never try to fetch/parse as HTML. */
const SKIP_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip", "gz", "tar",
  "rar", "7z", "jpg", "jpeg", "png", "gif", "webp", "svg", "ico", "bmp",
  "tiff", "mp3", "mp4", "wav", "avi", "mov", "webm", "css", "js", "json",
  "xml", "rss", "woff", "woff2", "ttf", "eot", "wasm", "map",
]);

/** Pages larger than this are skipped rather than parsed. */
const MAX_PAGE_BYTES = 2_000_000;

/** Fetch a public URL with a timeout. Returns null on any failure. */
async function fetchWithTimeout(
  url: string,
  ms: number
): Promise<Response | null> {
  try {
    return await safeFetch(url, {
      timeoutMs: ms,
      headers: { "User-Agent": USER_AGENT },
      maxRedirects: 5,
      maxBytes: MAX_PAGE_BYTES,
    });
  } catch {
    return null;
  }
}

/** True when a URL clearly points at a non-HTML asset by its extension. */
function hasSkippableExtension(url: string): boolean {
  try {
    const { pathname } = new URL(url);
    const idx = pathname.lastIndexOf(".");
    if (idx < 0) return false;
    const ext = pathname.slice(idx + 1).toLowerCase();
    return SKIP_EXTENSIONS.has(ext);
  } catch {
    return true;
  }
}

/** Normalize a URL: drop hash, keep query. Returns null if invalid. */
function normalizeUrl(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Extract <loc> values from sitemap XML. */
function parseSitemapLocs(xml: string): string[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const locs: string[] = [];
  $("loc").each((_, el) => {
    const text = $(el).text().trim();
    if (text) locs.push(text);
  });
  return locs;
}

/** Fetch a sitemap and return its <loc> URLs, expanding nested sitemaps one level deep. */
async function fetchSitemapUrls(sitemapUrl: string): Promise<string[]> {
  const res = await fetchWithTimeout(sitemapUrl, REQUEST_TIMEOUT_MS);
  if (!res || !res.ok) return [];
  const xml = await res.text();
  const locs = parseSitemapLocs(xml);

  const pageUrls: string[] = [];
  const nestedSitemaps = locs.filter((u) => /\.xml(\?|$)/i.test(u));

  if (nestedSitemaps.length > 0 && nestedSitemaps.length === locs.length) {
    // This is a sitemap index: expand nested sitemaps one level deep.
    for (const nested of nestedSitemaps) {
      const res2 = await fetchWithTimeout(nested, REQUEST_TIMEOUT_MS);
      if (!res2 || !res2.ok) continue;
      pageUrls.push(...parseSitemapLocs(await res2.text()));
    }
  } else {
    pageUrls.push(...locs);
  }

  return pageUrls;
}

/** True if both URLs share the same hostname. */
function sameHost(a: string, b: string): boolean {
  try {
    return new URL(a).hostname === new URL(b).hostname;
  } catch {
    return false;
  }
}

/** The pages a site's sitemap lists: same host, HTML only, at most maxPages. */
async function listFromSitemap(
  source: { type: string; url: string },
  maxPages: number
): Promise<string[]> {
  const sitemapUrl =
    source.type === "sitemap"
      ? source.url
      : `${new URL(source.url).origin}/sitemap.xml`;

  const pages = new Set<string>();
  for (const raw of await fetchSitemapUrls(sitemapUrl)) {
    if (pages.size >= maxPages) break;
    const url = normalizeUrl(raw, source.url);
    if (!url || !sameHost(url, source.url) || hasSkippableExtension(url)) {
      continue;
    }
    pages.add(url);
  }
  return [...pages];
}

/**
 * Read a site one page at a time: the start page, the pages it links to and
 * those in the sitemap or, without one, every page reached by following links. Pages are handed over
 * as they're read, because holding a large site in memory would exhaust it.
 */
async function* walkSite(
  source: { type: string; url: string },
  read: PageReader,
  maxPages: number
): AsyncGenerator<{
  url: string;
  page: ExtractedPage | string;
  /** Pages found so far, this one included. */
  found: number;
}> {
  const listed = await listFromSitemap(source, maxPages);
  const start = source.type === "sitemap" ? null : normalizeUrl(source.url);
  // A Set keeps insertion order and visits what's added while looping.
  const urls = new Set(start ? [start, ...listed].slice(0, maxPages) : listed);

  for (const url of urls) {
    const page = await read(url);
    // Sitemaps can be incomplete, so the start page's links count too.
    const followLinks = start && (listed.length === 0 || url === start);
    if (followLinks && typeof page !== "string") {
      for (const link of page.links) {
        if (urls.size >= maxPages) break;
        if (sameHost(link, source.url) && !hasSkippableExtension(link)) {
          urls.add(link);
        }
      }
    }
    yield { url, page, found: urls.size };
  }
}

export interface ExtractedPage {
  title: string | null;
  text: string;
  /** Absolute links found on the page, menus included. */
  links: string[];
}

/** Reads a page, or returns why it couldn't be read. */
type PageReader = (url: string) => Promise<ExtractedPage | string>;

/** Extract a title and readable text from a page's HTML. */
function extractFromHtml(html: string, url: string): ExtractedPage {
  const $ = cheerio.load(html);

  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    const link = normalizeUrl($(el).attr("href") ?? "", url);
    if (link) links.add(link);
  });

  // Title preference: <title>, then og:title, then first <h1>.
  const title =
    $("title").first().text().trim() ||
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("h1").first().text().trim() ||
    null;

  // Strip boilerplate and non-content elements before reading text.
  $(
    "script, style, nav, footer, header, noscript, svg, form, iframe, " +
      "[role=navigation], [data-nosnippet], .cookie, .cookie-banner, #cookie"
  ).remove();

  // Prefer main/article content; fall back to the body.
  const container = $("main").first().length
    ? $("main").first()
    : $("article").first().length
      ? $("article").first()
      : $("body");

  // Keep words in neighbouring elements apart ("Pricing$9" -> "Pricing $9").
  container.find("*").append(" ");

  const text = container.text().replace(/\s+/g, " ").trim();

  return { title: title || url, text, links: [...links] };
}

/** Less text than this suggests the page is filled in by JavaScript. */
const SPARSE_TEXT_CHARS = 800;

/**
 * Create a page reader. With a renderer, pages that have scripts but little
 * text are loaded again in a browser.
 */
function createPageReader(renderer: PageRenderer | null): PageReader {
  return async (url) => {
    const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);
    if (!res || !res.ok) {
      return res ? `HTTP ${res.status}` : "could not be reached";
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html")) {
      return `skipped non-HTML (${contentType || "unknown"})`;
    }
    const html = await res.text();
    const page = extractFromHtml(html, url);
    if (
      !renderer ||
      page.text.length >= SPARSE_TEXT_CHARS ||
      !/<script/i.test(html)
    ) {
      return page;
    }
    const renderedHtml = await renderer.render(url);
    if (!renderedHtml) return page;
    const rendered = extractFromHtml(renderedHtml, url);
    return rendered.text.length > page.text.length ? rendered : page;
  };
}

/** Add a page to the knowledge base. Throws if it can't be. */
async function indexPage(
  projectId: string,
  sourceId: string,
  url: string,
  page: ExtractedPage | string
): Promise<void> {
  if (typeof page === "string") throw new Error(page);
  if (!page.text) throw new Error("no readable text");
  await ingestText({
    projectId,
    sourceId,
    title: page.title,
    url,
    fileName: null,
    text: page.text,
  });
}

/** A running crawl updates its job at least this often. */
const HEARTBEAT_MS = 30_000;

/** False once finished, or if the server restarted and it went quiet. */
export function isCrawlActive(job: {
  status: string;
  updatedAt: Date;
}): boolean {
  return (
    (job.status === "queued" || job.status === "running") &&
    Date.now() - job.updatedAt.getTime() < 4 * HEARTBEAT_MS
  );
}

/** Queue a crawl of a source and start it in the background. */
export async function startCrawl(
  projectId: string,
  sourceId: string
): Promise<string> {
  const job = await prisma.crawlJob.create({
    data: { projectId, sourceId, status: "queued" },
    select: { id: true },
  });

  // TODO(production): use a real job queue (e.g. BullMQ / a worker). Running
  // in-process means a crawl is lost if the server restarts part-way.
  void runCrawl({ projectId, sourceId, jobId: job.id }).catch(async (err) => {
    await prisma.crawlJob
      .update({
        where: { id: job.id },
        data: {
          status: "failed",
          errorMessage: safeMessage(err),
          finishedAt: new Date(),
        },
      })
      .catch(() => {
        /* best-effort: e.g. the project was deleted mid-crawl */
      });
  });

  return job.id;
}

/**
 * Run a crawl job for a source: discover pages, extract text, and ingest each
 * as a Document. Per-page failures are collected and do not abort the job.
 */
export async function runCrawl(args: RunCrawlArgs): Promise<void> {
  const { projectId, sourceId, jobId } = args;

  const source = await prisma.source.findUnique({
    where: { id: sourceId },
    select: {
      id: true,
      type: true,
      url: true,
      project: { select: { organizationId: true } },
    },
  });
  if (!source || !source.url) {
    await prisma.crawlJob.update({
      where: { id: jobId },
      data: {
        status: "failed",
        finishedAt: new Date(),
        errorMessage: "Source not found or has no URL.",
      },
    });
    await prisma.source
      .update({ where: { id: sourceId }, data: { status: "error" } })
      .catch(() => {});
    throw new Error(`Crawl aborted: source ${sourceId} not found or missing URL.`);
  }

  await prisma.crawlJob.update({
    where: { id: jobId },
    data: { status: "running", startedAt: new Date() },
  });
  await prisma.source.update({
    where: { id: sourceId },
    data: { status: "crawling" },
  });

  const failures: string[] = [];
  let pagesFound = 0;
  let pagesIndexed = 0;

  // Saved as it goes so the dashboard can show "12 of 30 pages".
  const reportProgress = () =>
    prisma.crawlJob.update({
      where: { id: jobId },
      data: { pagesFound, pagesIndexed },
    });

  // A slow page can take a while; show that we're still going.
  const heartbeat = setInterval(
    () => void reportProgress().catch(() => {}),
    HEARTBEAT_MS
  );
  const renderer = isJavaScriptRenderingEnabled() ? new PageRenderer() : null;

  try {
    const { organizationId } = source.project;
    const { pages: maxPages } = await getPlan(organizationId);
    const site = { type: source.type, url: source.url };
    const read = createPageReader(renderer);

    for await (const { url, page, found } of walkSite(site, read, maxPages)) {
      pagesFound = found;
      if (!(await hasRoomForPage(organizationId, projectId, url))) {
        failures.push(PAGES_USED_UP);
        break;
      }
      try {
        await indexPage(projectId, sourceId, url, page);
        pagesIndexed += 1;
      } catch (err) {
        const reason = err instanceof Error ? err.message : "unknown error";
        failures.push(`${url}: ${reason}`);
      }
      await reportProgress();
    }

    const errorMessage =
      failures.length > 0
        ? `${failures.length} page(s) failed:\n${failures.slice(0, 20).join("\n")}`
        : null;

    // Nothing indexed means the crawl failed, whatever the reason; reporting
    // "ready" would hide an unreachable or empty site.
    const succeeded = pagesIndexed > 0;

    await prisma.crawlJob.update({
      where: { id: jobId },
      data: {
        status: succeeded ? "completed" : "failed",
        finishedAt: new Date(),
        pagesFound,
        pagesIndexed,
        errorMessage:
          errorMessage ?? (succeeded ? null : "No pages were found to index."),
      },
    });
    await prisma.source.update({
      where: { id: sourceId },
      data: succeeded
        ? { status: "ready", lastSyncedAt: new Date() }
        : { status: "error" },
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "unknown error";
    await prisma.crawlJob.update({
      where: { id: jobId },
      data: {
        status: "failed",
        finishedAt: new Date(),
        pagesFound,
        pagesIndexed,
        errorMessage: reason,
      },
    });
    await prisma.source
      .update({ where: { id: sourceId }, data: { status: "error" } })
      .catch(() => {});
    throw new Error(`Crawl failed for source ${sourceId}: ${reason}`);
  } finally {
    clearInterval(heartbeat);
    await renderer?.close();
  }
}

/**
 * On-demand "live crawl" fallback used when the knowledge base cannot answer a
 * visitor's question. It fetches a small number of pages from the project's
 * configured website and ingests them so retrieval can be retried immediately
 * (and so the KB improves over time). Kept deliberately small and resilient:
 * any failure just yields fewer indexed pages — it never throws.
 *
 * Seed selection order:
 *   1. The project's most recent website/sitemap Source.
 *   2. Otherwise, the Project.domain (a website Source is created on the fly).
 *
 * ingestText() dedupes by content hash, so repeated fallbacks are cheap and do
 * not re-embed unchanged pages.
 */
export async function liveCrawlProjectWebsite(args: {
  projectId: string;
  maxPages?: number;
}): Promise<{ pagesIndexed: number }> {
  const { projectId } = args;
  const maxPages = args.maxPages ?? getLiveCrawlMaxPages();

  try {
    const seed = await resolveLiveCrawlSeed(projectId);
    if (!seed) return { pagesIndexed: 0 };

    // A visitor is waiting, so don't start a browser here.
    const read = createPageReader(null);
    let pagesIndexed = 0;
    for await (const { url, page } of walkSite(seed, read, maxPages)) {
      try {
        // Only pages we don't have. Reading a known page again without a
        // browser could replace its text with an empty JavaScript shell.
        const known = await prisma.document.findFirst({
          where: { projectId, url, status: { not: "error" } },
          select: { id: true },
        });
        if (known) continue;
        if (!(await hasRoomForPage(seed.organizationId, projectId, url))) break;
        await indexPage(projectId, seed.sourceId, url, page);
        pagesIndexed += 1;
      } catch {
        // Ignore per-page failures during the live fallback.
      }
    }

    if (pagesIndexed > 0) {
      await prisma.source
        .update({
          where: { id: seed.sourceId },
          data: { status: "ready", lastSyncedAt: new Date() },
        })
        .catch(() => {});
    }

    return { pagesIndexed };
  } catch {
    // The fallback must never break the chat flow.
    return { pagesIndexed: 0 };
  }
}

/**
 * Find (or bootstrap) a website/sitemap source to seed the live crawl from.
 * Returns null when the project has no website source and no domain.
 */
async function resolveLiveCrawlSeed(
  projectId: string
): Promise<{
  sourceId: string;
  organizationId: string;
  type: string;
  url: string;
} | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { domain: true, organizationId: true },
  });
  if (!project) return null;
  const { organizationId } = project;

  const existing = await prisma.source.findFirst({
    where: { projectId, type: { in: ["website", "sitemap"] }, url: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { id: true, type: true, url: true },
  });
  if (existing?.url) {
    return {
      sourceId: existing.id,
      organizationId,
      type: existing.type,
      url: existing.url,
    };
  }

  // Fall back to the project's domain, creating a website source on demand.
  const domain = project.domain?.trim();
  if (!domain) return null;

  const url = /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
  if (!normalizeUrl(url)) return null;

  const created = await prisma.source.create({
    data: {
      projectId,
      type: "website",
      url,
      title: domain,
      status: "pending",
    },
    select: { id: true, type: true, url: true },
  });
  return { sourceId: created.id, organizationId, type: created.type, url };
}
