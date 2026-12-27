/**
 * Plans, and what each customer has used. The AI account is ours, so every
 * question, page and upload costs us money. Counts live in the database:
 * unlike the short-term limits in lib/rateLimit.ts they survive restarts, and
 * they belong to the organization, so deleting a website doesn't reset them.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** What is counted per calendar month (UTC). */
export type Metered = "questions" | "crawls" | "uploads" | "leads";

/** null = unlimited. */
interface Plan {
  name: string;
  /** US dollars a month. After a change, run `npm run stripe:setup`. */
  price: number;
  /** Websites at once. */
  websites: number | null;
  /** Web pages in the knowledge base at once, across all websites. */
  pages: number;
  /** Per month. */
  questions: number | null;
  /** Per month: times a website may be read, the first included. */
  crawls: number;
  /** Per month. */
  uploads: number;
  /** Per month: leads whose contact details are shown. */
  leads: number | null;
  /** Questions a month after which we're warned. Never blocks anyone. */
  fairUseQuestions?: number;
}

/** Every plan limit in one place. Organization.plan holds the key. */
export const PLANS = {
  free: {
    name: "Free",
    price: 0,
    websites: 1,
    pages: 50,
    questions: 10,
    crawls: 5,
    uploads: 5,
    leads: 3,
  },
  basic: {
    name: "Basic",
    price: 20,
    websites: 3,
    pages: 1_000,
    questions: 2_000,
    crawls: 30,
    uploads: 100,
    leads: null,
  },
  enterprise: {
    name: "Enterprise",
    price: 100,
    websites: null,
    pages: 10_000,
    questions: null,
    crawls: 300,
    uploads: 1_000,
    leads: null,
    fairUseQuestions: 25_000,
  },
} satisfies Record<string, Plan>;

export async function getPlan(organizationId: string): Promise<Plan> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { plan: true },
  });
  const plans: Record<string, Plan> = PLANS;
  return plans[org?.plan ?? ""] ?? PLANS.free;
}

const currentMonth = () => new Date().toISOString().slice(0, 7);

const COLUMNS: Record<Metered, Prisma.Sql> = {
  questions: Prisma.raw('"questions"'),
  crawls: Prisma.raw('"crawls"'),
  uploads: Prisma.raw('"uploads"'),
  leads: Prisma.raw('"leads"'),
};

/**
 * Count one use if the plan allows it. Returns false when this month's
 * allowance is used up. A single statement, so simultaneous requests can't
 * overshoot.
 */
export async function consume(
  organizationId: string,
  what: Metered
): Promise<boolean> {
  const plan = await getPlan(organizationId);
  const limit = plan[what];
  const column = COLUMNS[what];
  const withinLimit =
    limit === null
      ? Prisma.empty
      : Prisma.sql`WHERE "Usage".${column} < ${limit}`;
  const rows = await prisma.$queryRaw<{ used: number }[]>`
    INSERT INTO "Usage" ("organizationId", "month", ${column})
    VALUES (${organizationId}, ${currentMonth()}, 1)
    ON CONFLICT ("organizationId", "month")
    DO UPDATE SET ${column} = "Usage".${column} + 1
    ${withinLimit}
    RETURNING ${column} AS "used"
  `;
  if (rows.length === 0) return false;

  if (
    what === "questions" &&
    plan.fairUseQuestions &&
    rows[0].used > plan.fairUseQuestions
  ) {
    await warnAboutFairUse(organizationId, plan.fairUseQuestions);
  }
  return true;
}

/** Log one warning per organization and month. */
async function warnAboutFairUse(organizationId: string, fairUse: number) {
  const { count } = await prisma.usage.updateMany({
    where: { organizationId, month: currentMonth(), fairUseWarned: false },
    data: { fairUseWarned: true },
  });
  if (count === 0) return;
  console.warn(
    `[usage] FAIR USE: organization ${organizationId} has passed ${fairUse} questions this month. It is not being limited; contact them.`
  );
}

/** Give back a use that came to nothing. */
export async function refund(
  organizationId: string,
  what: Metered
): Promise<void> {
  await prisma.usage.updateMany({
    where: { organizationId, month: currentMonth(), [what]: { gt: 0 } },
    data: { [what]: { decrement: 1 } },
  });
}

function countPages(organizationId: string): Promise<number> {
  return prisma.document.count({
    where: {
      project: { organizationId },
      url: { not: null },
      status: { not: "error" },
    },
  });
}

/** May this page be indexed? Updating one we already have is always fine. */
export async function hasRoomForPage(
  organizationId: string,
  projectId: string,
  url: string
): Promise<boolean> {
  const known = await prisma.document.findFirst({
    where: { projectId, url, status: { not: "error" } },
    select: { id: true },
  });
  if (known) return true;
  const [plan, pages] = await Promise.all([
    getPlan(organizationId),
    countPages(organizationId),
  ]);
  return pages < plan.pages;
}

/** The plan and what has been used of it, for the dashboard. */
export async function getUsage(organizationId: string) {
  const [plan, usage, websites, pages] = await Promise.all([
    getPlan(organizationId),
    prisma.usage.findUnique({
      where: {
        organizationId_month: { organizationId, month: currentMonth() },
      },
    }),
    prisma.project.count({ where: { organizationId } }),
    countPages(organizationId),
  ]);
  return {
    plan: plan.name,
    websites: { used: websites, limit: plan.websites },
    pages: { used: pages, limit: plan.pages },
    questions: { used: usage?.questions ?? 0, limit: plan.questions },
    crawls: { used: usage?.crawls ?? 0, limit: plan.crawls },
    uploads: { used: usage?.uploads ?? 0, limit: plan.uploads },
    leads: { used: usage?.leads ?? 0, limit: plan.leads },
  };
}

export const PAGES_USED_UP =
  "You've reached the number of pages your plan includes.";
export const CRAWLS_USED_UP =
  "You've used all of this month's website updates on your plan. They reset at the start of next month.";
export const UPLOADS_USED_UP =
  "You've used all of this month's uploads on your plan. They reset at the start of next month.";
