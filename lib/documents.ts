/**
 * Document ingestion: turn extracted text into a Document plus embedded
 * DocumentChunks.
 *
 * pgvector note: the `embedding` column is not in the Prisma Client, so chunks
 * are inserted via raw SQL with the vector cast to `::vector`.
 */

import { createHash, randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { chunkText } from "@/lib/chunkText";
import { LlmError, getLlmClientForProject } from "@/lib/llm";

export interface IngestTextArgs {
  projectId: string;
  sourceId: string;
  title: string | null;
  url: string | null;
  fileName: string | null;
  text: string;
}

export interface IngestTextResult {
  documentId: string;
  chunkCount: number;
  /** True when identical content was already indexed for this project. */
  duplicate?: boolean;
}

export const AI_BUSY =
  "Our AI service is busy right now. Please try again in a few minutes.";

/** Roughly 300 printed pages. Every character costs us an embedding. */
const MAX_TEXT_CHARS = 500_000;

/** sha256 hex digest of the given text. */
function hashContent(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Format a numeric vector as a pgvector string literal: [a,b,c]. */
function toVectorString(values: number[]): string {
  return `[${values.join(",")}]`;
}

/**
 * Ingest a single document's text. Dedupes by (projectId, contentHash); on a
 * hash collision the existing document is returned without re-indexing.
 */
export async function ingestText(
  args: IngestTextArgs
): Promise<IngestTextResult> {
  const { projectId, sourceId, title, url, fileName, text } = args;

  if (text.length > MAX_TEXT_CHARS) {
    throw new Error("This is too long. Split it into smaller files.");
  }
  const contentHash = hashContent(text);

  // When a page is read again and has changed, its old version must go, or
  // answers could quote last month's prices.
  const removeOldVersions = async () => {
    if (!url) return;
    await prisma.document.deleteMany({
      where: { projectId, url, contentHash: { not: contentHash } },
    });
  };

  // Dedupe: identical content for the same project is indexed only once.
  const existing = await prisma.document.findFirst({
    where: { projectId, contentHash },
    select: { id: true, status: true },
  });
  if (existing && existing.status !== "error") {
    await removeOldVersions();
    return { documentId: existing.id, chunkCount: 0, duplicate: true };
  }
  if (existing) {
    // An earlier attempt failed part-way (e.g. no API key yet). Drop it and
    // its partial chunks so this attempt really indexes the content.
    await prisma.document.deleteMany({
      where: { projectId, contentHash, status: "error" },
    });
  }

  const document = await prisma.document.create({
    data: {
      projectId,
      sourceId,
      title,
      url,
      fileName,
      contentHash,
      status: "pending",
    },
    select: { id: true },
  });
  const documentId = document.id;

  const sourceTitle = title ?? fileName ?? null;
  const sourceUrl = url ?? null;

  try {
    const chunks = chunkText(text);
    const llm = await getLlmClientForProject(projectId);

    for (const chunk of chunks) {
      const embedding = await llm.createEmbedding(chunk.content);
      const vector = toVectorString(embedding);
      const id = randomUUID();

      // Prisma parameterizes each value; the ::vector cast applies to the bound
      // string param so the embedding is stored correctly.
      await prisma.$executeRaw`
        INSERT INTO "DocumentChunk"
          (id, "projectId", "documentId", content, embedding,
           "tokenCount", "chunkIndex", "sourceTitle", "sourceUrl", "createdAt")
        VALUES
          (${id}, ${projectId}, ${documentId}, ${chunk.content}, ${vector}::vector,
           ${chunk.tokenCount}, ${chunk.chunkIndex}, ${sourceTitle}, ${sourceUrl}, NOW())
      `;
    }

    await prisma.document.update({
      where: { id: documentId },
      data: { status: "indexed" },
    });

    await removeOldVersions();
    return { documentId, chunkCount: chunks.length };
  } catch (err) {
    await prisma.document
      .update({ where: { id: documentId }, data: { status: "error" } })
      .catch(() => {
        /* best-effort status update; surface the original error below */
      });
    if (err instanceof LlmError) {
      // The AI account is ours, so its errors are for our logs, not customers.
      console.error("[ingest] AI provider error", err);
      throw new Error(AI_BUSY);
    }
    const reason = err instanceof Error ? err.message : "unknown error";
    throw new Error(`Failed to index document ${documentId}: ${reason}`);
  }
}
