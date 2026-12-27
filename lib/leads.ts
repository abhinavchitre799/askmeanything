/** Leads: visitors who left their email in the chat for the business to reply. */
import { prisma } from "@/lib/prisma";
import { isBillingEnabled } from "@/lib/billing";
import { sendLeadEmail } from "@/lib/email";
import { consume, getPlan } from "@/lib/usage";

/** Sending the form again this soon corrects the last lead, not a new one. */
const SAME_LEAD_MS = 60 * 60_000;

/** How much of the conversation goes in the email. */
const EMAILED_MESSAGES = 20;

/** Contact details of leads past the plan's allowance stay hidden. */
export async function hidesExtraLeads(organizationId: string) {
  return (await getPlan(organizationId)).leads !== null;
}

/** Where a website's leads are emailed: its own address, or the account's. */
export async function getLeadRecipient(project: {
  organizationId: string;
  leadEmail: string | null;
}): Promise<string | null> {
  if (project.leadEmail) return project.leadEmail;
  const owner = await prisma.user.findFirst({
    where: { organizationId: project.organizationId },
    orderBy: { createdAt: "asc" },
    select: { email: true },
  });
  return owner?.email ?? null;
}

/**
 * Save a lead. Returns a function that emails it to the business, or null if
 * this visitor has only sent the form again. Returns false if the visitor has
 * no such conversation.
 */
export async function saveLead(args: {
  projectId: string;
  conversationId: string;
  visitorId: string;
  email: string;
  name: string | null;
}): Promise<false | null | (() => Promise<void>)> {
  const { projectId, conversationId, visitorId, email, name } = args;
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, projectId, visitorId },
    select: {
      messages: {
        orderBy: { createdAt: "desc" },
        take: EMAILED_MESSAGES,
        select: { role: true, content: true },
      },
      project: {
        select: {
          name: true,
          domain: true,
          leadEmail: true,
          organizationId: true,
        },
      },
    },
  });
  const question = conversation?.messages.find((m) => m.role === "user");
  if (!conversation || !question) return false;

  const recent = await prisma.lead.findFirst({
    where: {
      conversationId,
      createdAt: { gt: new Date(Date.now() - SAME_LEAD_MS) },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, email: true },
  });
  if (recent?.email === email) {
    if (name) {
      await prisma.lead.update({ where: { id: recent.id }, data: { name } });
    }
    return null;
  }

  // Nothing is hidden while there's no way to pay for the rest.
  const { project } = conversation;
  const withinPlan = await consume(project.organizationId, "leads");
  const overLimit = !withinPlan && isBillingEnabled();
  await prisma.lead.create({
    data: {
      projectId,
      conversationId,
      email,
      name,
      question: question.content,
      overLimit,
    },
  });

  return async () => {
    const to = await getLeadRecipient(project);
    if (!to) return;
    await sendLeadEmail(to, {
      website: project.domain ?? project.name,
      contact: overLimit ? null : { email, name },
      question: question.content,
      messages: [...conversation.messages].reverse(),
    });
  };
}
