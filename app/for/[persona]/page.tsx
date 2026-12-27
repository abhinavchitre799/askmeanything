import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Film } from "@/components/home/Film";
import { Building } from "@/components/home/Scene";
import { PERSONAS } from "@/components/home/content";
import {
  Closing,
  Faqs,
  Heading,
  Hero,
  Pricing,
  Shell,
} from "@/components/home/ui";

type Props = { params: Promise<{ persona: string }> };

const find = (slug: string) => PERSONAS.find((p) => p.slug === slug);

/** Rebuilt now and then, so prices follow the server's payment settings. */
export const revalidate = 300;

export const dynamicParams = false;

export function generateStaticParams() {
  return PERSONAS.map(({ slug }) => ({ persona: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const persona = find((await params).persona);
  if (!persona) return {};
  return {
    title: `AskMeAnything for ${persona.name.toLowerCase()}`,
    description: persona.summary,
  };
}

/** What AskMeAnything does for one kind of customer. */
export default async function PersonaPage({ params }: Props) {
  const persona = find((await params).persona);
  if (!persona) notFound();

  return (
    <Shell>
      <Hero title={persona.headline} intro={persona.intro}>
        <Building scene={persona.scene}>
          <Film story={persona.story} />
        </Building>
      </Hero>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <Heading>{persona.pointsTitle}</Heading>
        <dl className="mt-12 grid gap-10 md:grid-cols-3">
          {persona.points.map((point) => (
            <div key={point.title}>
              <dt className="text-xl font-semibold text-moon">{point.title}</dt>
              <dd className="mt-2 leading-relaxed">{point.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-y border-[#29424b] bg-[#0c1d25]">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <Heading>{persona.questionsTitle}</Heading>
          <ul className="mt-12 flex flex-wrap gap-4">
            {persona.questions.map((question) => (
              <li
                key={question}
                className="rounded-2xl rounded-br-sm bg-lamp px-5 py-3 text-lg text-night"
              >
                {question}
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-prose leading-relaxed">
            If the answer is on your website or in a document you upload, the
            chat can give it.
          </p>
        </div>
      </section>

      <Pricing note={persona.planText} />
      <Faqs items={persona.faqs} />
      <Closing />
    </Shell>
  );
}
