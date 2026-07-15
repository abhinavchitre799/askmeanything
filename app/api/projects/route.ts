import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { createProjectSchema, formatZodError } from "@/lib/validation";
import { withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/**
 * POST /api/projects
 * Create a project under the signed-in user's organization, plus default
 * widget settings. GET lists the organization's projects.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const body = await req.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return fail(formatZodError(parsed.error), 400);
    }
    const { name, domain } = parsed.data;

    const project = await prisma.project.create({
      data: {
        organizationId,
        name,
        domain: domain ?? null,
        widgetSettings: { create: {} },
      },
    });

    return ok(project, 201);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

export const GET = withOrgAuth(async (_req, _ctx, organizationId) => {
  try {
    const projects = await prisma.project.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { sources: true, documents: true } } },
    });
    return ok(projects);
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
