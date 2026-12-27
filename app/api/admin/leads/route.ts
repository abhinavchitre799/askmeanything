import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { canSendEmail } from "@/lib/email";
import { ok, fail, safeMessage } from "@/lib/http";
import { getLeadRecipient, hidesExtraLeads } from "@/lib/leads";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";

export const runtime = "nodejs";

/** GET /api/admin/leads?projectId=...   a website's newest leads and settings. */
export const GET = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return fail("projectId query parameter is required", 400);
    }
    const project = await assertProjectInOrg(prisma, projectId, organizationId);
    if (!project) return fail("Project not found", 404);

    const [leads, hidesExtra, recipient] = await Promise.all([
      prisma.lead.findMany({
        where: { projectId },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      hidesExtraLeads(organizationId),
      getLeadRecipient(project),
    ]);

    return ok({
      enabled: project.leadsEnabled,
      leadEmail: project.leadEmail,
      recipient,
      emailsWork: canSendEmail(),
      leads: leads.map((lead) => {
        const hidden = lead.overLimit && hidesExtra;
        return {
          id: lead.id,
          conversationId: lead.conversationId,
          question: lead.question,
          createdAt: lead.createdAt,
          hidden,
          email: hidden ? null : lead.email,
          name: hidden ? null : lead.name,
        };
      }),
    });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
