# AskMeAnything — in plain language

**A smart chat bubble for your website that answers visitors' questions using
your own content — and never makes things up.**

---

## What it is

Think of it as a **smart receptionist** for your website.

You let it "read" your website and any documents you upload. After that, a small
chat bubble appears in the corner of your site. Visitors can type any question,
and the receptionist answers them — using only what it read — and shows links
back to where it found the answer.

If it doesn't know something, it says so honestly and offers to take the
visitor's email so you can reply, instead of inventing an answer.

---

## Why people want this

- **Visitors get instant answers** at 2am without waiting for support.
- **You stop answering the same questions** over and over.
- **You get leads.** Visitors who want a demo, a price or a person can leave their
  email, and you get it with the whole conversation.
- **No wrong answers.** It only speaks from your real content, with sources.
- **One line to install.** Paste a single tag and it shows up on your site.
- **Nothing technical to set up.** No AI account or key needed.

---

## How it works, in 3 steps

### 1. Add your website
Type your website's address. That's the whole form.

### 2. Let it read
It reads your pages, throws away the clutter (menus, footers, popups), and
remembers the real content by **meaning** — not just keywords. You can watch it
work, and add **files** (PDF, JPG or PNG, Excel, Word, text) if you like.

### 3. Copy the code
Try the chat right there, then paste one line into your site:

```html
<script src="https://YOUR_DOMAIN/widget.js" data-project-id="YOUR_ID"></script>
```

That's it — the chat bubble is live.

---

## The clever part: it fills its own gaps

If a visitor asks something the receptionist hasn't read yet, it doesn't give
up. It **quickly reads a few more pages of your live website right then**,
learns the answer, and replies — and it **remembers** what it learned so the
next person gets an instant answer. The knowledge base improves itself over time.

---

## What it will *not* do (on purpose)

- It **never demands personal info** — visitors get answers without giving a name
  or email. Leaving an email is always optional, and you can turn that form off.
- It **never invents** facts, prices, or promises. If your content doesn't say
  it, the bubble won't claim it.
- For sensitive topics (legal, billing, account-specific), it politely points
  people to contact you directly.

---

## Who it's for

- **Small businesses & SaaS** — answer product, pricing, and how-to questions.
- **Documentation & help centers** — a search box that actually answers.
- **Anyone with a website** and a few docs who wants self-serve support.

---

## Plans

| | Free | Basic | Enterprise |
|---|---|---|---|
| Questions a month | 10 | 2,000 | Unlimited (fair use) |
| Leads you can see a month | 3 | Unlimited | Unlimited |
| Pages it can learn | 50 | 1,000 | 10,000 |
| Websites | 1 | 3 | Unlimited |

---

## What you need to run the service

- A place to host a web app (it's built with Next.js).
- A PostgreSQL database (with the free `pgvector` add-on for the "memory").
- One AI API key, used for all customers.
- Optionally, an email service (Resend or Brevo) to confirm new customers'
  addresses, email leads and reset passwords, and Stripe to take payments.

Full setup steps are in the [README](README.md).

---

## The honest limitations (today)

- Very large websites take a long time to read.

---

*Short version: it reads your site and documents, answers visitors from that
knowledge with sources, fills gaps by reading your live site on the fly, and
never makes things up.*
