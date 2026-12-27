import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, tooManyRequests, withCors } from "@/lib/http";
import { saveLead } from "@/lib/leads";
import { isOriginAllowed } from "@/lib/originCheck";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { formatZodError, leadSchema } from "@/lib/validation";

export const runtime = "nodejs";

/** CORS preflight. */
export function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

/**
 * POST /api/leads   a visitor leaves their email in the chat. Public, like
 * /api/chat, and only for a visitor who has already asked something.
 */
export async function POST(req: NextRequest) {
  try {
    const parsed = leadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return withCors(fail(formatZodError(parsed.error), 400));
    }
    const { projectId, conversationId, visitorId } = parsed.data;

    const limit = hitAll([
      { key: `lead:ip:${clientIp(req)}`, rule: LIMITS.leadPerIp },
      { key: `lead:visitor:${visitorId}`, rule: LIMITS.leadPerVisitor },
    ]);
    if (!limit.allowed) return withCors(tooManyRequests(limit.retryAfterSec));

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { domain: true, leadsEnabled: true },
    });
    if (!project) return withCors(fail("Unknown project", 404));
    if (
      !project.leadsEnabled ||
      !isOriginAllowed(
        req.headers.get("origin"),
        project.domain,
        req.headers.get("host")
      )
    ) {
      return withCors(fail("This form isn't enabled for this website.", 403));
    }

    const projectLimit = hitAll([
      { key: `lead:project:${projectId}`, rule: LIMITS.leadPerProject },
    ]);
    if (!projectLimit.allowed) {
      return withCors(tooManyRequests(projectLimit.retryAfterSec));
    }

    const sendEmail = await saveLead({
      projectId,
      conversationId,
      visitorId,
      email: parsed.data.email,
      name: parsed.data.name || null,
    });
    if (sendEmail === false) {
      return withCors(fail("Ask a question first.", 404));
    }
    // The lead is saved, so the visitor needn't wait for the email, or hear
    // about it if it fails.
    if (sendEmail) {
      after(() =>
        sendEmail().catch((err) =>
          console.error("[leads] could not email a lead", err)
        )
      );
    }
    return withCors(NextResponse.json({ saved: true }));
  } catch (err) {
    console.error("[leads] failed to save a lead", err);
    return withCors(fail("Sorry, that didn't work. Please try again.", 500));
  }
}
