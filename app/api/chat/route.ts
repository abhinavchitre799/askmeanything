import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail, tooManyRequests } from "@/lib/http";
import { isOriginAllowed } from "@/lib/originCheck";
import { LIMITS, clientIp, hitAll } from "@/lib/rateLimit";
import { chatRequestSchema, formatZodError } from "@/lib/validation";
import { generateAnswer } from "@/lib/answer";
import { LlmError } from "@/lib/llm";
import { isTransientLlmError } from "@/lib/llm/retry";
import { consume, refund } from "@/lib/usage";
import { isOrgVerified } from "@/lib/verification";

export const runtime = "nodejs";

/**
 * CORS headers for the cross-origin widget. "*" is safe: no cookies are used,
 * and POST rejects sites a project doesn't allow with a readable error.
 */
function withCors<T extends NextResponse>(res: T): T {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

/** CORS preflight. */
export function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

/** Shown to visitors, who needn't know about the owner's plan. */
const UNAVAILABLE =
  "The chat isn't available right now. Please contact the company directly.";

/**
 * POST /api/chat   visitor-facing Q&A endpoint. Errors are kept generic so we
 * never leak internals to anonymous visitors. No lead/contact info is collected.
 */
export async function POST(req: NextRequest) {
  let refundQuestion: (() => Promise<void>) | null = null;
  try {
    const ipLimit = hitAll([
      { key: `chat:ip:${clientIp(req)}`, rule: LIMITS.chatPerIp },
    ]);
    if (!ipLimit.allowed) {
      return withCors(tooManyRequests(ipLimit.retryAfterSec));
    }

    const body = await req.json().catch(() => null);
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return withCors(fail(formatZodError(parsed.error), 400));
    }
    const { projectId, messages } = parsed.data;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, domain: true, organizationId: true },
    });
    if (!project) {
      return withCors(fail("Unknown project", 404));
    }
    if (
      !isOriginAllowed(
        req.headers.get("origin"),
        project.domain,
        req.headers.get("host")
      )
    ) {
      return withCors(fail("This chat isn't enabled for this website.", 403));
    }

    const projectLimit = hitAll([
      { key: `chat:project:${projectId}`, rule: LIMITS.chatPerProject },
    ]);
    if (!projectLimit.allowed) {
      return withCors(tooManyRequests(projectLimit.retryAfterSec));
    }

    const visitorId = parsed.data.visitorId || randomUUID();

    // The latest user-authored message, falling back to the last message.
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const content = (lastUser ?? messages[messages.length - 1])?.content?.trim();
    if (!content) {
      return withCors(fail("No question provided", 400));
    }

    // Counted before any AI call, wherever the question comes from: the
    // customer's site, the dashboard's test chat or a script. It also covers
    // the pages generateAnswer may fetch on demand (at most once a question).
    const { organizationId } = project;
    if (
      !(await isOrgVerified(organizationId)) ||
      !(await consume(organizationId, "questions"))
    ) {
      return withCors(fail(UNAVAILABLE, 503));
    }
    refundQuestion = () => refund(organizationId, "questions");

    // Reuse the most recent conversation for this visitor, else start one.
    let conversation = await prisma.conversation.findFirst({
      where: { projectId, visitorId },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });
    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: { projectId, visitorId },
        select: { id: true },
      });
    }
    const conversationId = conversation.id;

    await prisma.message.create({
      data: { conversationId, role: "user", content },
    });

    // An empty knowledge base is NOT an error: generateAnswer returns a safe
    // fallback (usedContext:false) which we relay as a normal 200.
    const { answer, sources } = await generateAnswer({
      projectId,
      question: content,
    });
    refundQuestion = null; // answered, so it counts

    await prisma.message.create({
      data: {
        conversationId,
        role: "assistant",
        content: answer,
        // Cast: Prisma's Json input type doesn't accept a typed object array directly.
        sourcesJson: sources as unknown as Prisma.InputJsonValue,
      },
    });

    // Touch conversation so updatedAt reflects the latest activity.
    await prisma.conversation.update({
      where: { id: conversationId },
      data: {},
    });

    return withCors(
      NextResponse.json({ answer, sources, conversationId }, { status: 200 })
    );
  } catch (err) {
    // Log server-side; return a safe generic message to the visitor.
    console.error("[chat] failed to answer question", err);
    await refundQuestion?.().catch((e) =>
      console.error("[chat] could not refund a question", e)
    );
    if (
      isTransientLlmError(err) ||
      (err instanceof LlmError && err.code === "rate_limited")
    ) {
      return withCors(
        fail("The assistant is busy right now. Please try again in a minute.", 503)
      );
    }
    return withCors(
      fail("Sorry, something went wrong answering your question.", 500)
    );
  }
}
