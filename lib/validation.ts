/**
 * Zod schemas + helpers for request validation across API routes.
 * Keeps validation logic in one place and out of route handlers.
 */
import { z } from "zod";
import { domainToHost } from "@/lib/domain";

const domainSchema = z
  .string()
  .trim()
  .max(255)
  .refine((v) => domainToHost(v) !== null, "enter a domain like example.com");

export const createProjectSchema = z.object({
  name: z.string().min(1, "name is required").max(120),
  domain: domainSchema.optional(),
});

/** Only the domain is editable; null clears it (widget allowed on any site). */
export const updateProjectSchema = z.object({
  domain: domainSchema.nullable(),
});

export const signupSchema = z.object({
  // Normalized so "Jane@Example.com" and "jane@example.com" are the same
  // account — Postgres unique constraints are case-sensitive by default.
  email: z
    .string()
    .email("a valid email is required")
    .transform((v) => v.trim().toLowerCase()),
  password: z.string().min(8, "password must be at least 8 characters").max(200),
  organizationName: z.string().min(1, "organization name is required").max(120),
});

export const createSourceSchema = z.object({
  projectId: z.string().min(1, "projectId is required"),
  type: z.enum(["website", "sitemap", "upload", "manual"]),
  url: z.string().url("url must be a valid URL").optional(),
  title: z.string().max(255).optional(),
});

export const createCrawlSchema = z.object({
  projectId: z.string().min(1, "projectId is required"),
  sourceId: z.string().min(1, "sourceId is required"),
});

export const chatRequestSchema = z.object({
  projectId: z.string().min(1, "projectId is required"),
  visitorId: z.string().min(1).max(100).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(4000, "message is too long"),
      })
    )
    .min(1, "at least one message is required")
    .max(50),
});

export const llmConfigSchema = z
  .object({
    provider: z.enum(["google-gemini", "openai-compatible"]),
    // Omitted means "keep the stored key" (see lib/llm/storedKey.ts).
    apiKey: z.string().trim().min(1, "apiKey is required").optional(),
    chatModel: z.string().min(1, "chatModel is required"),
    embeddingModel: z.string().min(1, "embeddingModel is required"),
    apiBaseUrl: z.string().url("apiBaseUrl must be a valid URL").optional(),
    embeddingDimension: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (v) => v.provider !== "openai-compatible" || !!v.apiBaseUrl,
    { message: "apiBaseUrl is required for openai-compatible", path: ["apiBaseUrl"] }
  );

export type LlmConfigInput = z.infer<typeof llmConfigSchema>;

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type CreateSourceInput = z.infer<typeof createSourceSchema>;
export type CreateCrawlInput = z.infer<typeof createCrawlSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

/** Format a ZodError into a single human-readable string. */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((e) => `${e.path.join(".") || "body"}: ${e.message}`)
    .join("; ");
}
