import { getContactEmail } from "@/lib/env";
import { Shell } from "./ui";

export const COMPANY = "Helyx AI Studio, Inc.";

/** A long, plain page such as the terms. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <Shell>
      <article className="mx-auto max-w-2xl px-5 pb-24 pt-14 leading-relaxed">
        <h1 className="font-display text-4xl text-moon sm:text-5xl">{title}</h1>
        <p className="mt-4 text-sm">Last updated {updated}</p>
        {children}
      </article>
    </Shell>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10 space-y-4">
      <h2 className="text-xl font-semibold text-moon">{title}</h2>
      {children}
    </section>
  );
}

export function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-lamp">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function Contact() {
  const email = getContactEmail();
  return (
    <p>
      {COMPANY}, a Delaware corporation, United States.
      {email && (
        <>
          {" "}
          Email{" "}
          <a href={`mailto:${email}`} className="text-moon underline">
            {email}
          </a>
          .
        </>
      )}
    </p>
  );
}
