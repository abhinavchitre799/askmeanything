import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { isCrawlActive } from "@/lib/crawler";
import { PAGES_USED_UP } from "@/lib/usage";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

type Ctx = { params: { id: string } };

/** Below this (~800 characters in total) answers will be poor. */
const THIN_CONTENT_TOKENS = 200;

/**
 * GET /api/projects/[id]/status
 *
 * Where a website is in its setup:
 *  - reading: being crawled
 *  - ready:   has content to answer from
 *  - failed:  has nothing to answer from
 * canInstall says whether to offer the embed code: not during the first read,
 * but still while a website that was already read is being updated.
 */
export const GET = withOrgAuth<Ctx>(async (_req, { params }, organizationId) => {
  try {
    const project = await assertProjectInOrg(prisma, params.id, organizationId);
    if (!project) return fail("Website not found", 404);

    const [content, crawl, source, earlierCrawl] = await Promise.all([
      prisma.documentChunk.aggregate({
        where: { projectId: params.id },
        _sum: { tokenCount: true },
      }),
      prisma.crawlJob.findFirst({
        where: { projectId: params.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.source.findFirst({
        where: { projectId: params.id, type: { in: ["website", "sitemap"] } },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }),
      prisma.crawlJob.findFirst({
        where: { projectId: params.id, status: "completed" },
        select: { id: true },
      }),
    ]);

    const reading = crawl !== null && isCrawlActive(crawl);
    const tokens = content._sum.tokenCount ?? 0;

    return ok({
      state: reading ? "reading" : tokens > 0 ? "ready" : "failed",
      canInstall: tokens > 0 && (!reading || earlierCrawl !== null),
      thinContent: tokens < THIN_CONTENT_TOKENS,
      sourceId: crawl?.sourceId ?? source?.id ?? null,
      pagesFound: crawl?.pagesFound ?? 0,
      pagesIndexed: crawl?.pagesIndexed ?? 0,
      error: crawl && !reading ? explainFailure(crawl) : null,
    });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

/** Why a finished crawl got nothing, in words a website owner can act on. */
function explainFailure(crawl: {
  status: string;
  errorMessage: string | null;
}): string | null {
  if (crawl.status === "completed") return null;
  if (crawl.status !== "failed") return "Reading your website was interrupted.";

  const details = crawl.errorMessage ?? "";
  if (details.includes(PAGES_USED_UP)) return PAGES_USED_UP;
  if (details.includes("AI service")) {
    return "Our AI service is busy right now. Please try again in a few minutes.";
  }
  if (details.includes("no readable text")) {
    return "We opened your website but found no text on it to learn from.";
  }
  const status = details.match(/HTTP (\d{3})/)?.[1];
  if (status) {
    return `Your website refused to let us read it (error ${status}). It may block automated visitors.`;
  }
  return "We couldn't open any pages on your website.";
}
