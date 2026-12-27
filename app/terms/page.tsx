import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY, Contact, LegalPage, List, Section } from "@/components/home/Legal";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Terms of service | AskMeAnything",
  description: "The agreement for using AskMeAnything.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 27, 2026">
      <p className="mt-8">
        These terms are an agreement between you and {COMPANY}{" "}
        (&ldquo;we&rdquo;) for using AskMeAnything. By creating an account you
        accept them. If you&rsquo;re signing up for a business, you confirm that
        you&rsquo;re allowed to accept them for it.
      </p>

      <Section title="Your account">
        <p>
          You must be at least 18. Give us a real email address, keep your
          password private, and tell us if you think someone else has used your
          account. You&rsquo;re responsible for what happens in it.
        </p>
      </Section>

      <Section title="Your website and files">
        <p>
          Your content stays yours. You let us read, store and process it so the
          chat can answer from it. Only add websites and files that you own or
          have permission to use.
        </p>
        <p>
          The chat is public. It can tell visitors anything in the content you
          add, so don&rsquo;t add anything confidential.
        </p>
      </Section>

      <Section title="AI answers can be wrong">
        <p>
          Answers are written by AI. We tell it to use only your content and not
          to guess, but it can still make mistakes. Check how it answers before
          relying on it, and don&rsquo;t present its answers as medical, legal,
          financial or other professional advice.
        </p>
      </Section>

      <Section title="Your visitors">
        <p>
          You decide to put the chat on your website, so you&rsquo;re responsible
          for telling your visitors about it, including in your own privacy
          policy, and for answering their requests about their information. We
          handle their conversations to run the chat for you, as our{" "}
          <Link href="/privacy" className="text-moon underline">
            privacy policy
          </Link>{" "}
          describes.
        </p>
        <p>
          The chat can offer visitors a form to leave their email, which you can
          turn off. Use what they leave to reply to them, and follow the law on
          marketing emails before using it for anything else.
        </p>
      </Section>

      <Section title="What you can’t do">
        <List
          items={[
            "Break the law, or use the chat to deceive or harm people.",
            "Add content that infringes someone’s rights, or that contains malware.",
            "Attack, overload or probe the service, or get around its limits, for example by opening several free accounts.",
            "Copy the service or resell it as your own. Running it on your clients’ websites from your account is fine.",
          ]}
        />
      </Section>

      <Section title="Plans and payment">
        <p>
          Each plan&rsquo;s price and limits are on our{" "}
          <Link href="/#pricing" className="text-moon underline">
            pricing page
          </Link>
          . When a limit is reached, that feature pauses until the next month or
          until you upgrade. Enterprise&rsquo;s unlimited questions are subject to
          the fair use level shown there. We&rsquo;ll contact you if you go well
          past it.
        </p>
        <p>
          Paid plans are charged in US dollars, in advance, and renew every month
          until you cancel. You can cancel at any time from the Billing page and
          keep your plan until the end of the month you&rsquo;ve paid for. We
          don&rsquo;t refund part of a month unless the law requires it. Taxes may
          be added. We&rsquo;ll tell you at least 30 days before raising the price
          of your plan.
        </p>
      </Section>

      <Section title="Ending the agreement">
        <p>
          You can stop using the service at any time and ask us to delete your
          account. We may suspend or close an account that breaks these terms,
          doesn&rsquo;t pay or puts the service or others at risk. We&rsquo;ll
          give notice when we reasonably can.
        </p>
      </Section>

      <Section title="Our responsibility">
        <p>
          We work to keep the service running, but we provide it &ldquo;as
          is&rdquo; and &ldquo;as available&rdquo;, without warranties of any
          kind, including implied warranties of merchantability, fitness for a
          particular purpose and non-infringement.
        </p>
        <p>
          To the extent the law allows, we aren&rsquo;t liable for lost profits,
          lost data or indirect or consequential damages, and our total liability
          is limited to the greater of what you paid us in the 12 months before
          the claim and 100 US dollars. Nothing here limits liability that
          can&rsquo;t legally be limited.
        </p>
        <p>
          If someone brings a claim against us because of your content or because
          you broke these terms, you agree to cover the resulting costs.
        </p>
      </Section>

      <Section title="Law and changes">
        <p>
          Delaware law governs these terms, and disputes go to the state or
          federal courts in Delaware, unless the law where you live gives you
          other rights. We may update these terms. If a change is important,
          we&rsquo;ll tell you by email or in the dashboard before it takes
          effect.
        </p>
      </Section>

      <Section title="Contact">
        <Contact />
      </Section>
    </LegalPage>
  );
}
