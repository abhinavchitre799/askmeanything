/** Transactional email through Resend's HTTP API (no SDK). */
import { getAppUrl } from "@/lib/env";
import { createVerificationToken } from "@/lib/verification";

async function sendEmail(to: string, subject: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY and EMAIL_FROM must be set.");
    }
    console.log(`[email] Not configured. Would send to ${to}:\n${text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(
      `Resend refused the email (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
    );
  }
}

export async function sendVerificationEmail(user: {
  id: string;
  email: string;
}) {
  const link = `${getAppUrl()}/verify?token=${createVerificationToken(user)}`;
  await sendEmail(
    user.email,
    "Confirm your email for AskMeAnything",
    [
      "Welcome to AskMeAnything!",
      "",
      "Confirm your email address to add your website:",
      link,
      "",
      "The link works for 24 hours. If you didn't create this account, you can ignore this email.",
    ].join("\n")
  );
}
