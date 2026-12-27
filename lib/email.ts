/**
 * Transactional email over HTTP (no SDK; Render's free plan blocks SMTP).
 *
 * Resend needs a domain of ours. Brevo also works without one: it only asks
 * us to confirm a sender address, such as a Gmail one.
 */
import { getAppUrl } from "@/lib/env";
import { createResetToken } from "@/lib/passwordReset";
import { createVerificationToken } from "@/lib/verification";

interface Email {
  from: string;
  to: string;
  subject: string;
  text: string;
  /** Where replies go, if not to `from`. */
  replyTo?: string;
}

interface Provider {
  name: string;
  url: string;
  headers: Record<string, string>;
  body: (email: Email) => object;
}

/** The provider whose key is set; Resend if both are. */
function getProvider(): Provider | null {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    return {
      name: "Resend",
      url: "https://api.resend.com/emails",
      headers: { Authorization: `Bearer ${resendKey}` },
      body: ({ replyTo, ...email }) => ({
        ...email,
        ...(replyTo && { reply_to: replyTo }),
      }),
    };
  }
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    return {
      name: "Brevo",
      url: "https://api.brevo.com/v3/smtp/email",
      headers: { "api-key": brevoKey },
      body: ({ from, to, subject, text, replyTo }) => ({
        sender: parseAddress(from),
        to: [{ email: to }],
        subject,
        textContent: text,
        ...(replyTo && { replyTo: { email: replyTo } }),
      }),
    };
  }
  return null;
}

/** Split "AskMeAnything <hello@example.com>" into its parts. */
function parseAddress(address: string): { name?: string; email: string } {
  const match = address.match(/^(.*)<([^<>]+)>$/);
  if (!match) return { email: address };
  const name = match[1].trim().replace(/^"(.*)"$/, "$1");
  return { ...(name && { name }), email: match[2].trim() };
}

/** Whether we can email people. Without a provider, emails are only logged. */
export function canSendEmail(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    (getProvider() !== null && !!process.env.EMAIL_FROM?.trim())
  );
}

async function sendEmail(
  to: string,
  subject: string,
  text: string,
  replyTo?: string
) {
  const provider = getProvider();
  const from = process.env.EMAIL_FROM?.trim();
  if (!provider || !from) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "EMAIL_FROM and either RESEND_API_KEY or BREVO_API_KEY must be set."
      );
    }
    console.log(`[email] Not configured. Would send to ${to}:\n${text}`);
    return;
  }
  const res = await fetch(provider.url, {
    method: "POST",
    headers: { ...provider.headers, "Content-Type": "application/json" },
    body: JSON.stringify(provider.body({ from, to, subject, text, replyTo })),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(
      `${provider.name} refused the email (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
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

export async function sendPasswordResetEmail(user: {
  id: string;
  email: string;
  passwordHash: string;
}) {
  const link = `${getAppUrl()}/reset-password?token=${createResetToken(user)}`;
  await sendEmail(
    user.email,
    "Reset your AskMeAnything password",
    [
      "Someone asked to reset the password for your AskMeAnything account.",
      "",
      "Choose a new password here:",
      link,
      "",
      "The link works once, for one hour. If this wasn't you, ignore this email and your password stays the same.",
    ].join("\n")
  );
}

/** Tell a business about a visitor who left their email in its chat. */
export async function sendLeadEmail(
  to: string,
  lead: {
    website: string;
    /** null when the plan's allowance is used up. */
    contact: { email: string; name: string | null } | null;
    question: string;
    messages: { role: string; content: string }[];
  }
) {
  const { website, contact, question, messages } = lead;
  const app = getAppUrl();
  // Indented, so nothing a visitor types can pass for our own words.
  const quote = (text: string) =>
    text.slice(0, 2000).replace(/\r?\n/g, "\n    ");
  await sendEmail(
    to,
    `New lead from the chat on ${website}`,
    [
      `Someone left their email in the chat on ${website}.`,
      "",
      ...(contact
        ? [
            `Email: ${contact.email}`,
            ...(contact.name ? [`Name: ${contact.name}`] : []),
            "",
            "Reply to this email to answer them.",
          ]
        : [
            "Your plan's leads for this month are used up, so their contact details are hidden. Upgrade to see them:",
            `${app}/admin/billing`,
          ]),
      "",
      "They asked:",
      `    ${quote(question)}`,
      "",
      "The conversation:",
      ...messages.map(
        (m) => `  ${m.role === "user" ? "Visitor" : "Chat"}: ${quote(m.content)}`
      ),
      "",
      `All your leads: ${app}/admin/leads`,
      "",
      "You're getting this because this address receives the leads for this website on AskMeAnything. You can change that on the Leads page.",
    ].join("\n"),
    contact?.email
  );
}
