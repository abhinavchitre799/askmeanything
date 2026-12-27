import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage, tooManyRequests } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/rateLimit";
import { AI_BUSY, ingestText } from "@/lib/documents";
import { extractTextFromUpload } from "@/lib/extractText";
import { LlmError, getLlmClientForProject } from "@/lib/llm";
import { assertProjectInOrg, withOrgAuth } from "@/lib/orgScope";
import { UPLOADS_USED_UP, consume, refund } from "@/lib/usage";
import { UNVERIFIED_MESSAGE, isOrgVerified } from "@/lib/verification";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const TOO_LARGE = "Files can be up to 10 MB.";

/**
 * POST /api/upload   accept a multipart file upload, extract its text, and
 * ingest it into the project's knowledge base.
 */
export const POST = withOrgAuth(async (req: NextRequest, _ctx, organizationId) => {
  try {
    const limit = hitAll([
      { key: `uploadPerOrg:${organizationId}`, rule: LIMITS.uploadPerOrg },
    ]);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSec);

    if (!(await isOrgVerified(organizationId))) {
      return fail(UNVERIFIED_MESSAGE, 403);
    }

    // Reject on the declared size before buffering the body (allowing for
    // multipart overhead), then on the file's real size below.
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAX_UPLOAD_BYTES + 100_000) return fail(TOO_LARGE, 413);

    const form = await req.formData();
    const projectId = form.get("projectId");
    const file = form.get("file");

    if (typeof projectId !== "string" || !projectId) {
      return fail("projectId is required", 400);
    }
    if (!(file instanceof File)) {
      return fail("file is required", 400);
    }
    if (file.size > MAX_UPLOAD_BYTES) return fail(TOO_LARGE, 413);

    const project = await assertProjectInOrg(prisma, projectId, organizationId);
    if (!project) {
      return fail("Project not found", 404);
    }

    if (!(await consume(organizationId, "uploads"))) {
      return fail(UPLOADS_USED_UP, 403);
    }
    const res = await addFile(projectId, file).catch((err) =>
      fail(safeMessage(err), 500)
    );
    if (!res.ok) await refund(organizationId, "uploads");
    return res;
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});

/** Extract a file's text and add it to the project's knowledge base. */
async function addFile(projectId: string, file: File) {
  // One Source per upload for the MVP.
  const source = await prisma.source.create({
    data: {
      projectId,
      type: "upload",
      title: file.name,
      status: "ready",
      lastSyncedAt: new Date(),
    },
    select: { id: true },
  });

  const buffer = Buffer.from(await file.arrayBuffer());

  let text: string;
  try {
    text = await extractTextFromUpload({
      fileName: file.name,
      buffer,
      getLlm: () => getLlmClientForProject(projectId),
    });
  } catch (err) {
    await prisma.source
      .update({ where: { id: source.id }, data: { status: "error" } })
      .catch(() => {});
    if (err instanceof LlmError) {
      console.error("[upload] AI provider error", err);
      return err.code === "malformed_response"
        ? fail("We couldn't read all of this file. Try a clearer or shorter one.", 400)
        : fail(AI_BUSY, 503);
    }
    return fail(safeMessage(err), 400);
  }

  if (!text.trim()) {
    await prisma.source
      .update({ where: { id: source.id }, data: { status: "error" } })
      .catch(() => {});
    return fail("We couldn't find any text in this file.", 400);
  }

  let ingested: Awaited<ReturnType<typeof ingestText>>;
  try {
    ingested = await ingestText({
      projectId,
      sourceId: source.id,
      title: file.name,
      url: null,
      fileName: file.name,
      text,
    });
  } catch (err) {
    await prisma.source
      .update({ where: { id: source.id }, data: { status: "error" } })
      .catch(() => {});
    throw err;
  }
  const { documentId, chunkCount } = ingested;

  if (ingested.duplicate) {
    // The content belongs to an earlier source. Keeping a second row would
    // look indexed, but lose its content if the first one were removed.
    await prisma.source.delete({ where: { id: source.id } });
    return fail("This content is already in the knowledge base.", 409);
  }

  await prisma.source.update({
    where: { id: source.id },
    data: { status: "ready", lastSyncedAt: new Date() },
  });

  return ok({ sourceId: source.id, documentId, chunkCount }, 201);
}
