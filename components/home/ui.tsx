import Link from "next/link";
import { isBillingEnabled } from "@/lib/billing";
import { getHomepageProjectId } from "@/lib/env";
import { PLANS } from "@/lib/usage";
import { LiveChat, OpenChatButton } from "./LiveChat";
import { PERSONAS } from "./content";
import { body, display } from "./fonts";
import styles from "./home.module.css";

const focus =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-lamp focus-visible:ring-offset-2 focus-visible:ring-offset-night";

const NAV = [
  ...PERSONAS.map((p) => ({ href: `/for/${p.slug}`, label: p.name })),
  { href: "/#pricing", label: "Pricing" },
];

export function SignUpLink({
  children = "Create a free account",
  then,
}: {
  children?: React.ReactNode;
  /** Page to open once signed in. */
  then?: string;
}) {
  return (
    <Link
      href={`/login?mode=signup${then ? `&callbackUrl=${encodeURIComponent(then)}` : ""}`}
      className={`inline-block rounded-md bg-lamp px-6 py-3.5 font-semibold text-night hover:bg-[#ffd595] ${focus}`}
    >
      {children}
    </Link>
  );
}

/** Shown only when the homepage has its own chat. */
export function AskThisSite() {
  if (!getHomepageProjectId()) return null;
  return (
    <OpenChatButton
      className={`rounded-md border border-[#3b5660] px-6 py-3.5 font-semibold text-moon hover:border-lamp ${focus}`}
    >
      Ask this website
    </OpenChatButton>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-display text-balance text-3xl leading-tight text-moon sm:text-5xl">
      {children}
    </h2>
  );
}

/** Header, footer and colours shared by the public pages. */
export function Shell({ children }: { children: React.ReactNode }) {
  const projectId = getHomepageProjectId();
  return (
    <div
      className={`${display.variable} ${body.className} overflow-x-clip bg-night text-mist`}
    >
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-6">
        <Link href="/" className={`font-display text-xl text-moon ${focus}`}>
          AskMeAnything
        </Link>
        <nav className="flex items-center gap-7 text-sm">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`hidden hover:text-moon lg:block ${focus}`}
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/login"
            className={`rounded-md border border-[#3b5660] px-4 py-2 font-medium text-moon hover:border-lamp ${focus}`}
          >
            Sign in
          </Link>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-10 gap-y-5 px-5 py-10 text-sm">
        <p className="font-display text-lg text-moon">AskMeAnything</p>
        <nav className="flex flex-wrap gap-x-7 gap-y-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`hover:text-moon ${focus}`}
            >
              {item.label}
            </Link>
          ))}
          <Link href="/login" className={`hover:text-moon ${focus}`}>
            Sign in
          </Link>
          <Link href="/privacy" className={`hover:text-moon ${focus}`}>
            Privacy
          </Link>
          <Link href="/terms" className={`hover:text-moon ${focus}`}>
            Terms
          </Link>
        </nav>
      </footer>
      {projectId && <LiveChat projectId={projectId} />}
    </div>
  );
}

export function Hero({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section className="px-5 pt-10 sm:pt-16">
      <div className="mx-auto max-w-4xl text-center">
        <h1 className="font-display text-balance text-[2.75rem] leading-[1.05] text-moon sm:text-7xl">
          {title}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed">
          {intro}
        </p>
        <div className="mb-14 mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <SignUpLink />
          <AskThisSite />
          <span className="w-full text-sm">No card needed</span>
        </div>
      </div>
      {children}
    </section>
  );
}

/** One question and answer, drawn like the chat. */
export function Exchange({
  question,
  answer,
  source,
}: {
  question: string;
  answer: string;
  source?: string;
}) {
  return (
    // data-nosnippet: a made-up example our own chat shouldn't learn.
    <div
      data-nosnippet=""
      className="space-y-3 rounded-xl border border-[#29424b] bg-dusk p-5"
    >
      <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-lamp px-4 py-2.5 text-night">
        {question}
      </p>
      <div className="w-fit max-w-[95%] rounded-2xl rounded-bl-sm bg-[#213b45] px-4 py-2.5 text-moon">
        <p>{answer}</p>
        {source && (
          <p className="mt-2 text-sm">
            From <span className="bg-lamp px-1 text-night">{source}</span>
          </p>
        )}
      </div>
    </div>
  );
}

const count = (n: number | null, noun: string) =>
  n === null
    ? `Unlimited ${noun}s`
    : `${n.toLocaleString("en")} ${noun}${n === 1 ? "" : "s"}`;

export function Pricing({ note }: { note?: string }) {
  const canBuy = isBillingEnabled();
  return (
    <section id="pricing" className="mx-auto max-w-6xl scroll-mt-8 px-5 py-24">
      <Heading>Start free</Heading>
      <p className="mt-4 max-w-2xl text-lg">
        {note ?? "Try it on your own website before you pay anything."}
        {!canBuy && " You can’t buy the paid plans online yet; they’re coming soon."}
      </p>
      <div className="mt-12 grid border-y border-[#29424b] md:grid-cols-3 md:divide-x md:divide-[#29424b]">
        {(["free", "basic", "enterprise"] as const).map((key) => {
          const plan = PLANS[key];
          return (
            <div
              key={key}
              className="flex flex-col border-b border-[#29424b] py-8 last:border-b-0 md:border-b-0 md:px-8 md:first:pl-0 md:last:pr-0"
            >
              <h3 className="font-semibold text-moon">{plan.name}</h3>
              <p className="mt-3">
                <span className="font-display text-5xl text-moon">
                  ${plan.price}
                </span>{" "}
                a month
              </p>
              <ul className="mb-8 mt-6 space-y-2.5">
                <li className="text-moon">
                  {count(plan.questions, "question")} a month
                  {"fairUseQuestions" in plan && (
                    <span className="block text-sm text-mist">
                      Fair use is {plan.fairUseQuestions.toLocaleString("en")}.
                      Above that we&rsquo;ll get in touch, not cut you off.
                    </span>
                  )}
                </li>
                <li>
                  {count(plan.leads, "lead")}
                  {plan.leads !== null && " a month"}
                </li>
                <li>{count(plan.websites, "website")}</li>
                <li>{count(plan.pages, "page")} read</li>
                <li>{count(plan.uploads, "file upload")} a month</li>
              </ul>
              <div className="mt-auto">
                {key === "free" ? (
                  <SignUpLink />
                ) : canBuy ? (
                  <SignUpLink then="/admin/billing">
                    Choose {plan.name}
                  </SignUpLink>
                ) : (
                  <p className="py-3.5 font-medium">Coming soon</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Faqs({ items }: { items: { q: string; a: string }[] }) {
  return (
    <section className="mx-auto max-w-3xl px-5 pb-28">
      <Heading>Good to know</Heading>
      <div className="mt-8 divide-y divide-[#29424b] border-y border-[#29424b]">
        {items.map(({ q, a }) => (
          <details key={q} className="group">
            <summary
              className={`flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg text-moon [&::-webkit-details-marker]:hidden ${focus}`}
            >
              {q}
              <span
                aria-hidden="true"
                className="text-2xl leading-none text-lamp group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="pb-6 leading-relaxed">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className={`${styles.dawn} px-5 pb-40 pt-28 text-center`}>
      <Heading>Leave the light on.</Heading>
      <p className="mx-auto mb-8 mt-4 max-w-xl text-lg text-moon">
        Add your website tonight and let it answer the first question by morning.
      </p>
      <SignUpLink />
    </section>
  );
}
