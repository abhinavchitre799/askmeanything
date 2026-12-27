/** Words for the public pages. Businesses in the examples are made up. */

export interface Story {
  address: string;
  business: string;
  tagline: string;
  /** Page names shown while the website is being read. */
  pages: string[];
  /** The section of the page the answer comes from. */
  section: string;
  before: string;
  passage: string;
  time: string;
  question: string;
  answer: string;
}

export type SceneName = "shop" | "street" | "tower";

export interface Persona {
  slug: string;
  name: string;
  scene: SceneName;
  /** One line on the homepage. */
  summary: string;
  headline: string;
  intro: string;
  story: Story;
  pointsTitle: string;
  points: { title: string; text: string }[];
  questionsTitle: string;
  questions: string[];
  planText: string;
  faqs: { q: string; a: string }[];
}

export const PERSONAS: Persona[] = [
  {
    slug: "small-business",
    name: "Small businesses",
    scene: "shop",
    summary:
      "Answer opening hours, prices and bookings while you’re busy, or asleep.",
    headline: "Closed for the night. Still answering.",
    intro:
      "People look you up in the evening, on Sundays and while you’re with a customer. AskMeAnything answers them from your own website, so they don’t have to wait or go elsewhere.",
    story: {
      address: "fernandrye.example",
      business: "Fern & Rye Bakery",
      tagline: "Sourdough, pastries and cakes, baked daily.",
      pages: ["Home", "Our bread", "Cakes", "Opening hours", "Allergens", "Find us"],
      section: "Opening hours",
      before: "Tuesday to Saturday, 7am to 4pm.",
      passage: "Sunday, 8am to 1pm.",
      time: "2:14 am",
      question: "Are you open on Sunday?",
      answer: "Yes. On Sundays the bakery is open from 8am to 1pm.",
    },
    pointsTitle: "One less thing to look after",
    points: [
      {
        title: "Set up in one sitting",
        text: "Type your website’s address and watch it being read. Then paste one line of code, or send it to whoever looks after your site.",
      },
      {
        title: "No scripts to write",
        text: "You don’t have to think up questions and answers. If it’s on your website, the chat can use it.",
      },
      {
        title: "Your price list counts too",
        text: "Upload a menu, price list or leaflet as a PDF or Word file, and it answers from that as well.",
      },
    ],
    questionsTitle: "The questions you answer every week",
    questions: [
      "Do you have parking?",
      "Is there anything gluten-free?",
      "How much notice do you need for an order?",
      "Can I bring my dog?",
      "Do you take cards?",
      "Where are you exactly?",
    ],
    planText:
      "Start on Free to see how it answers. Basic suits a site with regular visitors.",
    faqs: [
      {
        q: "I’m not technical. Can I do this?",
        a: "Yes. The only technical step is pasting one line of code into your website. Most website builders have a box for this, often called “custom code” or “embed”.",
      },
      {
        q: "What if my website is out of date?",
        a: "The chat repeats what your website says, so fix the page first. Then click “Read again” in your dashboard.",
      },
    ],
  },
  {
    slug: "agencies",
    name: "Agencies",
    scene: "street",
    summary:
      "Give every client’s website its own chat, and manage them from one account.",
    headline: "Leave the lights on for every client.",
    intro:
      "Add a chat to each website you build. Each one learns only from its own site, answers only on its own domain, and lives in the same dashboard as the rest.",
    story: {
      address: "harbourdental.example",
      business: "Harbour Dental",
      tagline: "Family dentistry by the marina.",
      pages: ["Home", "Treatments", "New patients", "Fees", "Our team", "Contact"],
      section: "New patients",
      before: "We’re taking on new patients this season.",
      passage: "Your first visit takes about 45 minutes.",
      time: "9:47 pm",
      question: "How long is a first appointment?",
      answer: "A first visit takes about 45 minutes.",
    },
    pointsTitle: "Built for more than one website",
    points: [
      {
        title: "Kept separate",
        text: "Every website has its own content, conversations and code. One client’s chat never answers from another client’s pages.",
      },
      {
        title: "Quick to add to a launch",
        text: "Enter the finished site’s address, try the chat, and paste one line before you hand over.",
      },
      {
        title: "Something useful to report",
        text: "Read what visitors asked on each site, and send each client’s leads straight to their own inbox.",
      },
    ],
    questionsTitle: "One account, very different questions",
    questions: [
      "Do you see children? (dentist)",
      "Is delivery free? (florist)",
      "When does term start? (school)",
      "Can I change my booking? (hotel)",
      "Do you cover my area? (plumber)",
      "What should I bring? (climbing gym)",
    ],
    planText:
      "Basic covers three websites. Enterprise covers as many as you like. Questions are shared across all your websites.",
    faqs: [
      {
        q: "Do clients need their own account?",
        a: "No. You can manage every website from yours. Clients don’t have separate logins yet.",
      },
      {
        q: "Can I use it on a staging site?",
        a: "The chat answers on the website’s own domain and its subdomains. You can change that domain in your dashboard when the site goes live.",
      },
    ],
  },
  {
    slug: "large-companies",
    name: "Large companies",
    scene: "tower",
    summary:
      "Turn thousands of pages and policies into one place to ask.",
    headline: "Thousands of pages. One place to ask.",
    intro:
      "When a website grows to thousands of pages, people stop finding things. AskMeAnything reads them, answers in a sentence or two, and shows the page each answer came from.",
    story: {
      address: "northfieldwater.example",
      business: "Northfield Water",
      tagline: "Water services for the whole county.",
      pages: ["Billing", "Moving home", "Leaks", "Meters", "Water quality", "Help"],
      section: "Moving home",
      before: "You can move your account online.",
      passage: "Tell us at least five working days before you move.",
      time: "11:32 pm",
      question: "I’m moving house. When should I tell you?",
      answer: "At least five working days before you move. You can do it online.",
    },
    pointsTitle: "Answers your teams can stand behind",
    points: [
      {
        title: "Every answer can be checked",
        text: "Answers come from your published pages and documents, with links back to them.",
      },
      {
        title: "Clear about its limits",
        text: "When your content doesn’t cover something, the chat says so and offers to pass the question to your team.",
      },
      {
        title: "No forms in the way",
        text: "It doesn’t ask visitors for a name, email or phone number before it answers.",
      },
    ],
    questionsTitle: "Questions that shouldn’t need a phone call",
    questions: [
      "Which form do I need?",
      "How do I change my address?",
      "What does this charge mean?",
      "Who do I contact about a complaint?",
      "Where is my nearest branch?",
      "What documents should I bring?",
    ],
    planText:
      "Enterprise reads up to 10,000 pages and doesn’t cut off your questions.",
    faqs: [
      {
        q: "Can it answer questions about someone’s own account?",
        a: "No. It only knows your website and the documents you upload. It has no access to customer records.",
      },
      {
        q: "Do you offer single sign-on or team logins?",
        a: "Not yet. Today each organization has one login.",
      },
    ],
  },
];
