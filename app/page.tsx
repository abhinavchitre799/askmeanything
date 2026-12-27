import type { Metadata } from "next";
import Link from "next/link";
import { Film } from "@/components/home/Film";
import { Building, SceneTop } from "@/components/home/Scene";
import { getHomepageProjectId } from "@/lib/env";
import { PERSONAS } from "@/components/home/content";
import styles from "@/components/home/home.module.css";
import {
  Closing,
  Exchange,
  Faqs,
  Heading,
  Hero,
  Pricing,
  Shell,
} from "@/components/home/ui";

/** Rebuilt now and then, so prices follow the server's payment settings. */
export const revalidate = 300;

export const metadata: Metadata = {
  title: "AskMeAnything: a chat that answers from your website",
  description:
    "Add your website, copy one line of code, and visitors get answers from your own pages at any hour, with links to where each answer came from.",
};

const STEPS = [
  { title: "Add your website", text: "Type its address. That’s the whole form." },
  { title: "Let it read", text: "Watch it go through your pages, one by one." },
  { title: "Paste one line", text: "Try the chat, then add the code to your site." },
];

const EXTRAS = [
  {
    title: "Give it a knowledge base",
    text: "Add PDFs, photos, Excel sheets and Word files for the things that aren’t on your website. It can read scans and pictures of a price list too.",
  },
  {
    title: "Turn questions into leads",
    text: "When the chat can’t answer, or someone asks for a demo, a price or a person, they can leave their email. You get it with the whole conversation.",
  },
  {
    title: "Read what people ask",
    text: "Every conversation is in your dashboard. The questions show you what your website isn’t explaining.",
  },
  {
    title: "Tied to your domain",
    text: "The chat answers only on your website, so another site can’t copy your code and use up your questions.",
  },
];

const FAQS = [
  { q: "Do I need an AI account?", a: "No. The AI is included in every plan." },
  {
    q: "What happens when I run out of questions?",
    a: "The chat stays on your site and tells visitors it isn’t available right now. It starts answering again at the beginning of the next month.",
  },
  {
    q: "What counts as a lead?",
    a: "A visitor who leaves their email in your chat. On Free, you see the contact details of three a month. Any after that are saved, and shown when you upgrade.",
  },
  {
    q: "What if I change my website?",
    a: "Click “Read again” in your dashboard and the chat learns the new version.",
  },
  {
    q: "Does it work with every website?",
    a: "It works with most public websites. Some sites built entirely with JavaScript can’t be read automatically yet. If we find very little text on yours, we’ll tell you, and you can upload documents instead.",
  },
];

export default function HomePage() {
  return (
    <Shell>
      <Hero
        title="Closed for the night. Still answering."
        intro="AskMeAnything reads your website and adds a chat that answers your visitors’ questions from it, at any hour."
      >
        <Building scene="shop">
          <Film story={PERSONAS[0].story} />
        </Building>
      </Hero>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <Heading>Running in three steps</Heading>
        <ol className="mt-12 grid gap-10 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <p className="text-xl font-semibold text-moon">
                <span className="text-lamp">{i + 1}.</span> {step.title}
              </p>
              <p className="mt-2 leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
        <pre
          tabIndex={0}
          className="mt-12 overflow-x-auto rounded-lg border border-[#29424b] bg-dusk p-5 text-sm text-moon"
        >
          <code>{`<script src="https://…/widget.js" data-project-id="your-id"></script>`}</code>
        </pre>
      </section>

      <section className="border-y border-[#29424b] bg-[#0c1d25]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 lg:grid-cols-2">
          <div>
            <Heading>It answers from your words, or says it can&rsquo;t.</Heading>
            <p className="mt-6 max-w-prose text-lg leading-relaxed">
              Answers come from your pages and documents, with a link to the
              source. When your website doesn&rsquo;t cover something, the chat
              is told not to guess. It says so, and offers to take their email so
              you can reply.
            </p>
            {getHomepageProjectId() && (
              <p className="mt-4 max-w-prose text-lg leading-relaxed">
                Don&rsquo;t take our word for it. This website runs the same
                chat, so open it in the corner and ask about pricing or setup.
              </p>
            )}
          </div>
          <div className="space-y-5">
            <Exchange
              question="How far ahead should I order a cake?"
              answer="Cakes are made to order and need 48 hours’ notice."
              source="Cakes"
            />
            <Exchange
              question="Do you deliver?"
              answer="I couldn’t find that on this website. Leave your email and we’ll get back to you."
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <Heading>Who keeps the light on</Heading>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PERSONAS.map((persona) => (
            <Link
              key={persona.slug}
              href={`/for/${persona.slug}`}
              className="group overflow-hidden rounded-xl border border-[#29424b] bg-dusk hover:border-lamp focus:outline-none focus-visible:ring-2 focus-visible:ring-lamp"
            >
              <div className={styles.preview}>
                <SceneTop scene={persona.scene} />
              </div>
              <div className="p-6">
                <h3 className="font-display text-2xl text-moon">
                  {persona.name}
                </h3>
                <p className="mt-2 leading-relaxed">{persona.summary}</p>
                <p className="mt-4 font-medium text-lamp underline-offset-4 group-hover:underline">
                  See how it works for you
                </p>
              </div>
            </Link>
          ))}
        </div>
        <dl className="mt-20 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {EXTRAS.map((extra) => (
            <div key={extra.title}>
              <dt className="text-lg font-semibold text-moon">{extra.title}</dt>
              <dd className="mt-2 leading-relaxed">{extra.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Pricing />
      <Faqs items={FAQS} />
      <Closing />
    </Shell>
  );
}
