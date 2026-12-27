import type { Metadata } from "next";
import { COMPANY, Contact, LegalPage, List, Section } from "@/components/home/Legal";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Privacy policy | AskMeAnything",
  description: "What AskMeAnything collects, why, and how to have it deleted.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 27, 2026">
      <p className="mt-8">
        AskMeAnything is run by {COMPANY} (&ldquo;we&rdquo;). It lets a business
        put a chat on its website that answers questions from that
        business&rsquo;s own pages and files. This policy covers two groups:
        visitors who use a chat, and customers who have an account with us.
      </p>

      <Section title="If you use a chat on someone’s website">
        <p>
          You&rsquo;re talking to an AI, not a person. The business whose website
          you&rsquo;re on decides how its chat is used, and we run the chat for
          them. We store:
        </p>
        <List
          items={[
            "The questions you type and the answers you get. The business can read them in its dashboard.",
            "A random ID kept in your browser’s local storage, so your messages stay in one conversation. We don’t use it to follow you to other companies’ websites.",
            "Your email address, and your name if you add it, if you choose to leave them so the business can reply. The chat may offer this, for example when it can’t answer, but you never have to. We pass them to the business with your conversation, and it decides how to use them.",
          ]}
        />
        <p>
          Please don&rsquo;t type passwords, card numbers, health details or other sensitive
          information into the chat.
        </p>
        <p>
          To see or delete a conversation or your contact details, contact the business whose website you
          were on. You can also contact us, and we&rsquo;ll help them respond.
        </p>
      </Section>

      <Section title="If you have an account">
        <p>We store:</p>
        <List
          items={[
            "Your email address, your organization’s name and a scrambled (hashed) version of your password. We never see the password itself.",
            "The text we read from your website and from files you add. We keep the text, not the original file.",
            "How many questions, pages and files you’ve used each month.",
            "If you pay, your plan and a customer number from Stripe. Stripe handles your card details, and we never see the full number.",
          ]}
        />
      </Section>

      <Section title="What we use it for">
        <p>
          To run the service: answering questions, showing customers their
          conversations, passing on visitors&rsquo; contact details, keeping
          accounts secure, preventing abuse, taking
          payment and sending emails about your account. We don&rsquo;t sell
          personal information, show ads or use it to advertise to you elsewhere.
        </p>
        <p>
          Where the law asks for a legal basis, ours is our contract with our
          customers and our legitimate interest in running a safe, working
          service.
        </p>
      </Section>

      <Section title="Who else handles it">
        <p>These companies process information for us:</p>
        <List
          items={[
            "Google (Gemini) writes the answers. It receives the question, the conversation so far and the matching text from the business’s content. It also reads the pages, photos and scans customers add.",
            "Render runs our servers.",
            "Neon stores our database.",
            "Stripe takes payments.",
            "An email provider sends messages such as password resets and visitors’ contact details.",
          ]}
        />
        <p>
          We may also share information if the law requires it, or if our business
          is sold, in which case this policy continues to apply to it.
        </p>
        <p>
          Our servers and database are in the United States, so information from
          other countries is transferred there.
        </p>
      </Section>

      <Section title="Cookies">
        <p>
          We use cookies only to keep customers signed in and to protect sign-in.
          We don&rsquo;t use advertising or analytics cookies. The chat uses your
          browser&rsquo;s local storage, as described above.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          Customers&rsquo; content, conversations and visitors&rsquo; contact
          details stay until the customer removes the website from their
          dashboard, which deletes them all, or asks us to close their account.
          Customers can also delete one visitor&rsquo;s contact details. Copies in backups and server logs are removed
          later, as those expire. We may keep payment records for as long as tax
          law requires.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          Depending on where you live, you may have the right to see, correct,
          move or delete your information, or to object to how it&rsquo;s used.
          Contact us and we&rsquo;ll respond within the time your law sets. You
          can also complain to your local data protection authority.
        </p>
      </Section>

      <Section title="Children">
        <p>
          Accounts are for adults. The service isn&rsquo;t aimed at children under
          13, and we don&rsquo;t knowingly collect their information.
        </p>
      </Section>

      <Section title="Security and changes">
        <p>
          Connections are encrypted and access to our systems is limited, but no
          service can promise perfect security. If we change this policy,
          we&rsquo;ll update the date above. If the change is important,
          we&rsquo;ll also tell customers by email or in the dashboard.
        </p>
      </Section>

      <Section title="Contact">
        <Contact />
      </Section>
    </LegalPage>
  );
}
