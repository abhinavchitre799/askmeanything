import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { addWebsiteSchema } from "@/lib/validation";
import { withOrgAuth } from "@/lib/orgScope";
import { getEnvLlmConfig } from "@/lib/env";
import { findWebsite } from "@/lib/website";
import { startCrawl } from "@/lib/crawler";
import { CRAWLS_USED_UP, consume, getPlan, refund } from "@/lib/usage";
import { UNVERIFIED_MESSAGE, isOrgVerified } from "@/lib/verification";

export const runtime = "nodejs";

/**
 * POST /api/websites   { url }
 *
 * The whole setup in one call: check the site is reachable, create its project
 * (name and allowed widget domain come from the address) and start crawling.
 * Progress is polled from /api/projects/[id]/status.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const limit = hitAll([
      { key: `crawlPerOrg:${organizationId}`, rule: LIMITS.crawlPerOrg },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    if (!(await isOrgVerified(organizationId))) {
      return fail(UNVERIFIED_MESSAGE, 403);
    }

    const parsed = addWebsiteSchema.safeParse(
      await req.json().catch(() => null)
    );
    if (!parsed.success) {
      return fail("Enter a website address like example.com.", 400);
    }

    if (!getEnvLlmConfig()) {
      console.error("[websites] No AI provider is configured on this server.");
      return fail("Setup isn't available right now. Please try again later.", 503);
    }

    const site = await findWebsite(parsed.data.url);
    if ("error" in site) return fail(site.error, 422);

    if (!(await consume(organizationId, "crawls"))) {
      return fail(CRAWLS_USED_UP, 403);
    }
    let project: Awaited<ReturnType<typeof createWebsite>>;
    try {
      project = await createWebsite(organizationId, site);
    } catch (err) {
      await refund(organizationId, "crawls");
      if (err instanceof CannotAddWebsite) return fail(err.message, 409);
      throw err;
    }
    await startCrawl(project.id, project.sources[0].id);

    return ok({ id: project.id, name: project.name, domain: project.domain }, 201);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

class CannotAddWebsite extends Error {}

async function createWebsite(
  organizationId: string,
  site: { url: string; domain: string }
) {
  const { websites } = await getPlan(organizationId);
  return prisma.$transaction(async (tx) => {
    // Lock the organization, so two requests at once can't both pass the
    // checks below.
    await tx.$queryRaw`
      SELECT 1 FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE
    `;
    const existing = await tx.project.findMany({
      where: { organizationId },
      select: { domain: true },
    });
    if (existing.some((p) => p.domain === site.domain)) {
      throw new CannotAddWebsite(`You've already added ${site.domain}.`);
    }
    if (websites !== null && existing.length >= websites) {
      throw new CannotAddWebsite(
        `Your plan includes ${websites} website${websites === 1 ? "" : "s"}.`
      );
    }
    return tx.project.create({
      data: {
        organizationId,
        name: site.domain,
        domain: site.domain,
        widgetSettings: { create: {} },
        sources: {
          create: { type: "website", url: site.url, title: site.domain },
        },
      },
      include: { sources: { select: { id: true } } },
    });
  });
}
