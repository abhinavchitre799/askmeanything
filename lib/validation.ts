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

export const addWebsiteSchema = z.object({
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => domainToHost(v) !== null, "enter a website like example.com"),
});

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email("enter an email like name@example.com");

/** Only what's sent is changed. */
export const updateProjectSchema = z.object({
  /** null clears it (widget allowed on any site). */
  domain: domainSchema.nullable().optional(),
  leadsEnabled: z.boolean().optional(),
  /** null = the account's own address. */
  leadEmail: emailSchema.nullable().optional(),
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

export const verifyEmailSchema = z.object({
  token: z.string().min(1).max(2000),
});

export const forgotPasswordSchema = signupSchema.pick({ email: true });

export const resetPasswordSchema = signupSchema
  .pick({ password: true })
  .extend({ token: z.string().min(1).max(2000) });

export const billingActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("choose"),
    plan: z.enum(["basic", "enterprise"]),
  }),
  z.object({ action: z.literal("manage") }),
]);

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

export const leadSchema = z.object({
  projectId: z.string().min(1).max(100),
  conversationId: z.string().min(1).max(100),
  visitorId: z.string().min(1).max(100),
  email: emailSchema,
  // One line, so it can't pose as another part of the email we send.
  name: z
    .string()
    .max(100)
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type CreateCrawlInput = z.infer<typeof createCrawlSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

/** Format a ZodError into a single human-readable string. */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((e) => `${e.path.join(".") || "body"}: ${e.message}`)
    .join("; ");
}
