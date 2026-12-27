# AskMeAnything — Embeddable AI Website Q&A Widget

Ask and get answers to any questions related to your product. AskMeAnything
builds a knowledge base from your **website content** and **uploaded documents**,
then serves a **floating chat widget** any site can embed with one `<script>`
tag. Answers are grounded in retrieved content and cite their sources.

If the knowledge base can't answer a question, the widget **crawls your website
on demand** to look for the answer, indexes what it finds, and tries again.

> New here? Read **[PRODUCT.md](PRODUCT.md)** for a plain-language overview of
> what this does and who it's for.

---

## What it does

- **Admin dashboard** — add a website by its address, watch it being read, try
  the chat, copy the embed code, upload docs and view conversations.
- **Website ingestion** — sitemap parsing or same-domain BFS crawling, clean
  text extraction (boilerplate stripped), a headless browser for pages built with
  JavaScript, chunking, and embeddings.
- **Document ingestion** — TXT, Markdown, PDF, and DOCX uploads.
- **Vector search** — pgvector cosine similarity, strictly scoped per project.
- **Grounded answers** — a strict, provider-agnostic system prompt that refuses
  to invent facts and recommends contacting the company when unsure.
- **Live-crawl fallback** — when retrieval comes up empty, crawl the project's
  website on the fly, index it, and retry.
- **Embeddable widget** — vanilla JS, Shadow-DOM isolated, no React on the host.
- **Plans** — free, basic and enterprise limits per organization
  (`lib/usage.ts`).
- **Leads** — visitors can leave their email when the chat can't help. See
  [Leads](#leads).

## Tech stack

- Next.js 15 (App Router) + TypeScript + React 19
- Node.js route handlers (server-side only for all LLM calls)
- PostgreSQL + [pgvector](https://github.com/pgvector/pgvector)
- Prisma ORM
- Tailwind CSS
- Cheerio for HTML extraction, headless Chromium for JavaScript pages
- `fetch`-based LLM clients — **no provider SDKs**
- esbuild to bundle the standalone widget

---

## Setup

### 1. Prerequisites

- Node.js 22.17+
- PostgreSQL 14+ with the `vector` extension available

### 2. Install

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
# then edit .env (see "Environment variables" below)
```

### 4. Database + pgvector

Create a database and enable pgvector. The migration also runs
`CREATE EXTENSION IF NOT EXISTS vector;`, but the role must be allowed to create
extensions (superuser locally, or pre-enabled on managed hosts like Neon/Supabase).

```bash
createdb widget_ai
# optional manual enable:
psql widget_ai -c 'CREATE EXTENSION IF NOT EXISTS vector;'
```

> **Embedding dimension matters.** The migration creates the embedding column as
> `vector(768)` (Google Gemini `text-embedding-004`). If your embedding model
> outputs a different size (e.g. OpenAI `text-embedding-3-small` = 1536), edit
> `prisma/migrations/0001_init/migration.sql` and replace every `vector(768)`
> with your dimension **before** migrating, and set `EMBEDDING_DIMENSION` to match.

### 5. Run Prisma migrations

```bash
npx prisma generate           # generate the client
npx prisma migrate deploy     # apply prisma/migrations/0001_init
```

(During development you can use `npx prisma migrate dev` instead.)

### 6. Build the widget bundle + run

```bash
npm run build:widget          # bundles /public/widget.js
npm run dev                   # http://localhost:3000
```

`npm run build` runs the widget build and the Next.js build together.

---

## Environment variables

```bash
DATABASE_URL=                 # postgres connection string
APP_URL=                      # e.g. http://localhost:3000

# Signs/encrypts NextAuth session JWTs and email confirmation links. REQUIRED.
AUTH_SECRET=                  # openssl rand -base64 32

# AI provider used for every customer. REQUIRED.
LLM_PROVIDER=                 # "openai-compatible" | "google-gemini"

GOOGLE_GEMINI_API_KEY=
GOOGLE_GEMINI_CHAT_MODEL=
GOOGLE_GEMINI_EMBEDDING_MODEL=

LLM_API_BASE_URL=
LLM_API_KEY=
LLM_CHAT_MODEL=
LLM_EMBEDDING_MODEL=

# Password reset and lead emails need EMAIL_FROM and one of the two keys below.
# "true" also makes new customers confirm their email first; EMAIL_FROM and one
# key are then REQUIRED in production.
REQUIRE_EMAIL_CONFIRMATION=false
RESEND_API_KEY=               # https://resend.com, needs a domain you own
BREVO_API_KEY=                # or https://www.brevo.com, works without one
EMAIL_FROM=                   # on your Resend domain, or a confirmed Brevo sender
CONTACT_EMAIL=                # shown on the privacy policy and terms pages

# Optional tuning
EMBEDDING_DIMENSION=768       # must match your embedding model + the migration
LIVE_CRAWL_FALLBACK=true      # crawl the site on demand when the KB can't answer
LIVE_CRAWL_MAX_PAGES=5        # pages fetched during a live fallback
RETRIEVAL_MIN_SIMILARITY=0.3  # below this, the KB is "insufficient" -> fallback
```

**Never commit real keys.** All LLM calls happen server-side; keys are never
exposed to the browser or the widget.

---

## The AI key

**One server-wide key answers for every customer**, so whoever runs the app pays
for all usage. Customers never see or enter a key. Set `LLM_PROVIDER` and its
variables:

- **Google Gemini**: create a key at <https://aistudio.google.com/apikey> and use
  e.g. `gemini-2.5-flash` for chat and `gemini-embedding-001` for embeddings.
  Free tiers are rate-limited, so use a paid key in production.
- **OpenAI-compatible**: anything exposing `/chat/completions` and `/embeddings`
  (OpenAI, Together, Groq, OpenRouter, Ollama, …). Set the base URL, key and
  models.

Pick the embedding model before launch: vectors from different models can't be
compared, so after changing it every website has to be read again.

Projects created when customers brought their own key still work from that
(encrypted) key, but only on a server with no shared key set.

## Plans and limits

Limits per organization live in one table, `PLANS` in `lib/usage.ts`:

| | Free | Basic | Enterprise |
|---|---|---|---|
| Questions a month | 10 | 2,000 | unlimited |
| Pages in the knowledge base | 50 | 1,000 | 10,000 |
| Websites | 1 | 3 | unlimited |
| Website reads a month | 5 | 30 | 300 |
| Uploads a month | 5 | 100 | 1,000 |

- Months are calendar months in UTC. Test-chat questions count; questions that
  fail on our side are given back.
- When questions run out, visitors are told the chat isn't available, and the
  owner sees why in the dashboard.
- Enterprise is never cut off. Past 25,000 questions in a month the server logs
  one `[usage] FAIR USE` warning.

There is no billing yet. To change a customer's plan, set `Organization.plan` to
`free`, `basic` or `enterprise` in the database.

---

## How to use it

### Add a website

1. Sign up at <http://localhost:3000/signup>.
2. Under **Websites**, type your address and choose **Add website**. Its name and
   the domain the chat is allowed on come from the address, and reading starts
   straight away.
3. When it's done, try the chat and copy the embed code. If the site couldn't be
   read, or has very little text, the page says why.

The crawler reads the start page, the pages it links to and those in the sitemap;
without a sitemap it follows links throughout. It stays on the same domain and
stops at the plan's page limit. With `RENDER_JAVASCRIPT=true`, pages with little
text are opened in a headless browser in case they're built with JavaScript.

### Upload knowledge base files

On **Knowledge base → Add files**, pick PDF, JPG, PNG, WebP, Excel (`.xlsx`), Word
(`.docx`), `.txt` or `.md` files. Photos and scanned PDFs (up to 30 pages) are read
by the AI. Hidden sheets, rows and columns in Excel files are skipped. The text is
extracted, chunked, embedded, and stored in the same
vector index as website content. Answers cite the file name.

### Test chat

- The dashboard shows a live test chat for each website.
- Quick demo page: build the widget, then open
  <http://localhost:3000/widget-demo.html> and set its `data-project-id`.
- Or call the API directly:

  ```bash
  curl -X POST http://localhost:3000/api/chat \
    -H 'Content-Type: application/json' \
    -d '{"projectId":"YOUR_PROJECT_ID","messages":[{"role":"user","content":"What does this product do?"}]}'
  ```

  Response:

  ```json
  {
    "answer": "...",
    "sources": [{ "title": "...", "url": "...", "type": "website" }],
    "conversationId": "..."
  }
  ```

### View conversations

**Admin → Conversations** lists visitor conversations; click one to see the
messages and the sources cited for each answer.

---

## Embed the widget on another website

Build the bundle (`npm run build:widget`) so `/public/widget.js` exists, then add
one line to any site:

```html
<script
  src="https://YOUR_DOMAIN/widget.js"
  data-project-id="YOUR_PROJECT_ID"
  data-accent-color="#4f46e5"></script>
```

- `data-project-id` (required) scopes all answers to that project.
- `data-accent-color` (optional) themes the bubble/buttons.
- The widget derives the API origin from its own `src`, so host it from the same
  domain as the app. It renders inside a **Shadow DOM** (host styles can't leak
  in), shows a floating bubble → chat panel, keeps a local visitor id, preserves
  the conversation for the session, and is responsive on mobile.
- The widget only ever calls **your** `/api/chat` backend. All keys stay server-side.

---

## How the live website fallback works

When a visitor asks something the knowledge base can't answer confidently
(no chunks, or the best cosine similarity is below `RETRIEVAL_MIN_SIMILARITY`),
and `LIVE_CRAWL_FALLBACK` is enabled, `lib/answer.ts`:

1. Resolves a seed URL — the project's most recent website/sitemap source, or
   else the `Project.domain` (a website source is created on the fly).
2. Crawls up to `LIVE_CRAWL_MAX_PAGES` same-domain pages and indexes them
   (`ingestText` dedupes by content hash, so this is cheap on repeats).
3. Re-runs retrieval once and answers from the freshly indexed content.

A per-project 60-second cooldown prevents repeated questions from re-crawling on
every message. The fallback never throws — at worst it indexes nothing and the
assistant returns the safe "couldn't find that" message.

---

## Leads

The widget offers a "Leave your email and we'll get back to you" form:

- when the knowledge base (and live crawl) can't answer;
- when the visitor asks for a demo, a price or a person. The model marks these
  replies (`PERSON_MARK` in `lib/prompts.ts`);
- once, after four questions in a visit.

`POST /api/leads` saves the lead with the question, then emails it, with the
conversation, to `Project.leadEmail` or else the account's own address. Emails
need `EMAIL_FROM` and a Resend or Brevo key; without them leads only appear in
**Admin → Leads**, where each website can also change the address or turn the form
off.

Free shows the contact details of 3 leads a month (`leads` in `lib/usage.ts`). Later
ones are saved but hidden until the customer upgrades. Nothing is hidden while
Stripe isn't set up.

---

## Project structure

```
app/
  page.tsx                         landing
  (auth)/                          login/  signup/  verify/  (no admin nav)
  admin/                           admin dashboard (session-gated)
    layout.tsx  page.tsx  sources/  conversations/  leads/
  api/
    auth/[...nextauth]/  auth/signup/  auth/verify/  auth/resend-verification/
    account/  websites/  projects/  sources/  crawl/  upload/  chat/
    admin/conversations/  admin/conversations/[id]/  admin/leads/  leads/
components/
  admin/                           shared UI + project context + SignOutButton
lib/
  llm/  types.ts  openaiCompatibleClient.ts  googleGeminiClient.ts  index.ts
  env.ts  prisma.ts  validation.ts  http.ts  prompts.ts  orgScope.ts
  chunkText.ts  crawler.ts  documents.ts  retrieval.ts  answer.ts
  website.ts  renderer.ts  usage.ts  verification.ts  email.ts
auth.ts  auth.config.ts  middleware.ts   NextAuth config + route protection
prisma/  schema.prisma  migrations/0001_init/  .../0003_auth/
widget/  Widget.tsx  entry.ts  build-widget.ts  styles.css
public/  widget.js (generated)  widget-demo.html
```

---

## Error handling

Clear errors are surfaced for: missing `DATABASE_URL`, missing/invalid
`LLM_PROVIDER`, missing provider API key / chat model / embedding model, failed
crawls, failed embedding generation, failed chat completion, an empty knowledge
base, and "no relevant context found" (a safe fallback answer, not a crash).
Provider errors are mapped to typed codes (`invalid_api_key`, `rate_limited`,
`malformed_response`, …) and never leak secrets or raw internals to visitors.

## Security & privacy

- API keys are never exposed to the browser; all LLM calls are server-side.
- The widget only calls our own backend APIs and only ever sends a public
  `projectId` — no secrets reach the page.
- Project IDs are validated and retrieval is strictly scoped per project — chunks
  never cross project boundaries.
- Raw internal errors are not exposed to visitors.
- Only necessary conversation data is stored, plus the email and name a visitor
  chooses to leave.

## Authentication & multi-tenancy

**The admin dashboard and management APIs require sign-in and are scoped per
organization.** Every signup creates a brand-new `Organization` (self-serve
multi-tenant SaaS: no invite flow, no shared default org) — a user only ever
sees their own projects, keys, sources, and conversations.

How it works:

- **Sign up** at `/signup` with an email, password, and organization name.
  This creates an `Organization` and a `User` under it
  (`app/api/auth/signup/route.ts`), then signs you in.
- **Sign in** at `/login` — [Auth.js/NextAuth](https://authjs.dev) v5 with the
  Credentials provider: email + password, bcrypt-hashed (`bcryptjs`), JWT
  sessions (no session table). No OAuth app required.
- **Email confirmation** (off unless `REQUIRE_EMAIL_CONFIRMATION=true`) — signup
  emails a signed link valid for 24 hours. Until
  it's confirmed, adding websites, uploads and chat are refused
  (`lib/verification.ts`).
- **Route protection** — `middleware.ts` gates `/admin/*` and every management
  API route (`/api/projects`, `/api/sources`, `/api/upload`, `/api/crawl`,
  `/api/admin/*`) via an explicit allowlist matcher, redirecting
  unauthenticated page requests to `/login` and returning `401` JSON for
  unauthenticated API requests. `/api/chat` and `widget.js` are never in that
  matcher — they stay public by design.
- **Tenant scoping** — every management route re-checks the session's
  `organizationId` server-side (defense in depth beyond the middleware) and
  scopes its Prisma queries accordingly, via `lib/orgScope.ts`'s
  `getSessionOrg()` / `assertProjectInOrg()`.

The public surface
(`widget.js` + `POST /api/chat`) only accepts a `projectId` and carries no
secrets — so the embeddable widget is safe to ship cross-domain.

**Not included yet**: password reset.

## Taking payments

Basic and Enterprise are monthly Stripe subscriptions. Stripe hosts the payment,
card and cancellation pages; `lib/billing.ts` sets each organization's plan from
its subscription.

1. Set `STRIPE_SECRET_KEY`. A test key (`sk_test_…`) takes test cards only.
2. Run `npm run stripe:setup -- https://your-app.example`. It creates the
   prices, the customer portal settings and the webhook.
3. Set `STRIPE_WEBHOOK_SECRET` to the value it prints, and restart the app.

Repeat all three with the live key to take real payments. Plans bought in test
mode stay on their organizations, so set those back to `free` in the database
before going live. If a payment fails the plan stays
while Stripe retries, so in Stripe's billing settings choose to cancel the
subscription when every retry fails.

## Deploying publicly

`render.yaml` deploys the app to [Render](https://render.com): choose
**New > Blueprint**, pick this repo, and paste a `DATABASE_URL` for a Postgres
with pgvector (e.g. [Neon](https://neon.tech)). Set the AI provider and email
variables from [Environment variables](#environment-variables) too.
Any host that runs a long-lived Node process works the same way. Serverless
hosts can stop crawls part-way, because they run after the response is sent.

Protections on the public surface:

- **Rate limits** on chat, signup, login, crawls and uploads
  (`lib/rateLimit.ts`). Counters are in memory, so run a single instance.
- **Plan limits** on questions, pages, websites, crawls and uploads, counted in
  the database.
- **Widget origin check**: a project with a domain only answers on that domain,
  its subdomains and this app's own pages.
- **Private addresses blocked** for crawls and custom AI base URLs, checked on
  the connected IP and on every redirect (`lib/safeFetch.ts`).

---

## Known limitations

- No password reset yet. See
  [Authentication & multi-tenancy](#authentication--multi-tenancy) for what's
  shipped.
- Crawls and uploads run **inline in the request** (background promise for
  crawls). For real scale, move to a proper job queue/worker. (Marked TODO in
  `lib/crawler.ts`.)
- Token counting for chunking is an approximation (~4 chars/token), not a real
  tokenizer.
- Websites built with JavaScript need `RENDER_JAVASCRIPT=true` and a server with
  about 2 GB of memory (Render's free plan has 512 MB). One headless browser runs
  at a time. On Linux it has no sandbox of its own, so run it as a separate
  service before relying on it with untrusted sites.
- A crawl interrupted by a restart has to be started again.
- The pgvector dimension is fixed at migration time; changing embedding models
  later requires a migration.

## Next steps

- Password reset.
- Billing.
- Background job queue for crawling/ingestion with retries and progress.
- Configurable widget settings UI (welcome message, color, position) — the
  `WidgetSettings` model already exists.
- Re-ranking and hybrid (keyword + vector) retrieval.
- Incremental re-crawl / change detection via `contentHash`.
```
