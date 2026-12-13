<div align="center">

<img src="docs/media/banner.jpg" alt="Nova Bot: the NovaBot chat widget in three of its themes, Violet, Novacane and Aurora, beside the title" width="900">

# Nova Bot

**The front desk that never closes: a website assistant, a staff app and the back office behind Nova Agent, for Novacane Studios.**

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![Claude](https://img.shields.io/badge/AI-Claude-D97757?logo=anthropic&logoColor=white)](https://www.anthropic.com/claude)
[![D1](https://img.shields.io/badge/database-D1%20(SQLite)-003B57?logo=sqlite&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Tests](https://img.shields.io/badge/tests-900%2B-2EA44F?logo=vitest&logoColor=white)](#tests)
[![Nova Agent](https://img.shields.io/badge/works%20with-Nova%20Agent-B026FF)](https://github.com/tuniveza/nova-agent)
[![Licence](https://img.shields.io/badge/licence-all%20rights%20reserved-555)](#licence)

</div>

---

Nova Bot runs on Cloudflare Workers for [Novacane Studios](https://novacane.co.uk), a
recording studio in London. One Worker does five jobs:

| | What it is | Where |
|---|---|---|
| ✦ **NovaBot** | The chat assistant on the studio's website. Answers questions with Claude and gets bookings ready, always with the deposit first | `public/novabot.js`, `src/index.js` |
| ✦ **Portal** | The staff app: enquiries, chats, a smart calendar, quests, alerts, a staff chat with NovaBot, sign-in, everyone's planet and the team | Nova Agent's Portal panel (copied into `public/portal/`), `src/app-page.js`, `src/portal/` |
| ✦ **Admin pages** | Pages for admins (signed in with Portal) for referrals, enquiries, conversations, feedback, the booking system and the master list of links | `src/admin.js` |
| ✦ **Suite engines** | The memory behind **Index** and the sign-in behind **Portal**, shared by every Nova app | `src/memory/`, `src/portal/` |
| ✦ **Back office** | Money and invoices, contracts, the inbox, live chat, email campaigns, outreach, social posts, fan sign-ups and a public status page | `src/money.js`, `src/contracts.js`, `src/inbox.js` and friends |

It comes with a **sandbox**, so you can run the whole thing on your own computer without
any accounts.

> Every screenshot and animation here was made with made-up data (Dana Hollis, Eric
> Mensah, Kai and friends, `example.com` addresses and `07700 900xxx` numbers). No real
> customers appear anywhere.

## Contents

- [NovaBot, on the website](#novabot-on-the-website)
- [Options: sound, themes and position](#options-sound-themes-and-position)
- [The booking page](#the-booking-page)
- [Portal, the staff app](#portal-the-staff-app)
- [The admin pages](#the-admin-pages)
- [The back office](#the-back-office)
- [Index: the memory engine](#index-the-memory-engine)
- [Portal: one sign-in for the suite](#portal-one-sign-in-for-the-suite)
- [How it works](#how-it-works)
- [Run it locally (sandbox)](#run-it-locally-sandbox)
- [The build step](#the-build-step)
- [Configuration](#configuration)
- [Bookings](#bookings-nova-bots-own-booking-system)
- [Tests](#tests)
- [Deploying your own copy](#deploying-your-own-copy)
- [Project layout](#project-layout)
- [Works with Nova Agent](#works-with-nova-agent)

## NovaBot, on the website

<table>
  <tr>
    <td width="50%"><img src="docs/media/booking-card.gif" alt="Animated demo: typing a question, opening the booking card, choosing a session, day and time, and filling in details" width="100%"></td>
    <td width="50%"><img src="docs/media/hero.jpg" alt="NovaBot's chat widget open on a page, in Novacane's magenta and violet theme" width="100%"><br><sub>The chat widget on a page, with one of its professional greetings.</sub><br><br><img src="docs/media/booking-card.jpg" alt="The booking card with free start times and the visitor's details filled in" width="100%"><br><sub>The booking card: session, day, free start times and details, all in the chat.</sub></td>
  </tr>
</table>

- **It answers questions** (`src/index.js`). Claude answers from the studio's own
  information: prices, policies and booking rules. Every link it gives is checked, and
  anything made up is replaced with a real one.
- **Bookings** (`src/nova/`): Nova Bot's own booking system. The booking page (`/book`), the
  studio's Google Calendar as the diary, emails from the studio's Gmail, and a 50% deposit
  through Stripe. On the website, the customer books by paying the deposit; in Portal's
  staff chat NovaBot books for them and emails the deposit link. Changes to a booking that
  an AI suggests wait for an admin's Approve in Portal → Approvals.
- **The chat widget** (`public/novabot.js`, `public/novabot.css`): opens after the page
  loads, keeps out of the way of buttons and forms, remembers the conversation across
  pages, and has a "Keep chat closed" switch. Optional voice: speak to it (Whisper) and hear
  replies (the browser's voice or MeloTTS), on Workers AI or the VPS's own voice service. It greets visitors with one
  of 16 professional greetings, uses its own font and size whatever the website's, and the
  website's cursor follows the chosen theme.
- **Booking links and free times** (`src/nova/booking.js`): the sessions and prices in
  `src/nova/studio.js`, and the free start times in the studio's Google Calendar.
- **The booking card** (`src/nova/booking-form.js`): "Book a session" opens a card in the chat
  with the session, a strip of days, that day's free times and the visitor's details. The
  Worker checks the time again before anything happens.
- **Enquiries** (`src/enquiries.js`): NovaBot can take an enquiry, show the visitor a
  summary, and send it to the team once they confirm. It's saved for Portal and the
  admin pages, and can be emailed (from the studio's Gmail, or its own mail server).
- **Safety**: per-visitor rate limits, only allowed websites can use the chat, spam
  limits on enquiries, and IP addresses stored only as a hash.

## Options: sound, themes and position

The cogwheel at the bottom left of the chat opens **Options**. Everything is remembered in
the visitor's own browser.

<table>
  <tr>
    <td width="36%"><img src="docs/media/options.jpg" alt="The Options panel: this hour's sound, volume, seven themes, tinting the website, and five positions" width="100%"><br><sub>Options, open over the chat.</sub></td>
    <td width="32%"><img src="docs/media/themes.gif" alt="Animation: pressing each theme in turn, Novacane, Violet, Ember, Gold, Aurora, Ocean and Mono, and the whole chat changes colour" width="100%"><br><sub>The seven themes.</sub></td>
    <td width="32%"><img src="docs/media/position.gif" alt="Animation: the chat moving to the left, the centre, the top left, the top right and back to the right of the page" width="100%"><br><sub>Five positions.</sub></td>
  </tr>
</table>

- **Sound**: each hour has its own ambient sound. Keep it, ask for a new one, or set the volume.
- **Theme**: Novacane, Violet, Ember, Gold, Aurora, Ocean or Mono. The website's own cursor
  and buttons follow the theme too.
- **Tint the website**: off, soft or strong, with or without its videos.
- **Position**: left, centre, right, top left or top right (right unless chosen). The chat
  keeps the same sensible size on every screen.

## The booking page

<p align="center">
  <img src="docs/media/book-page.jpg" alt="The booking page: Book a session, with each session, what it includes and its price" width="720"><br>
  <sub><code>/book</code>: every session with what it includes and its price, then the day, time and details.</sub>
</p>

`/book` (`src/nova/book-page.js`) is the same booking system as the card in the chat. Each
stage of a booking shows in the studio's Google Calendar: **HOLD**, **BOOKED NOT PAID**,
**DEPOSIT PAID**, **PAID IN FULL**, and **CANCELLED** or **DIDN'T PAY**, kept greyed out and
free. The calendar can use a Google account of its own (Portal → Admin → Google → Calendar
account), with a sign-in link to send its owner.

## Portal, the staff app

The staff app (enquiries, website chats, bookings, alerts, Ask NovaBot and push to the
staff phones, plus sign-in, everyone's planet and the team) is Nova Agent's **Portal**
panel. Portal is part of it now. Its pages live in Nova Agent's repo (`web/portal`) and are
copied in at build time (see [The build step](#the-build-step)). Online it's at
`/portal/`; this Worker is its back end (`/app/api/*`, `src/app-page.js`, and `src/portal/`
for sign-in and the team). Portal's old address, `/app/`, redirects to Portal, but phones
that installed Portal keep their push helper (`/app/sw.js`). Its guide and pictures are in
Nova Agent's `docs/apps/portal`.

## The admin pages

`/admin`, in Portal's look and themes. Sign in with Portal as an admin; signed out,
it sends you to Portal and back.

| Page | What's there |
|---|---|
| **Referrals** (`/admin`) | Referral codes, the appointments they brought in, and a CSV report |
| **Enquiries** | Every enquiry, mark done, and a test email |
| **Conversations** | Recent chats (kept 90 days), one in full with `?chat=ID` |
| **Feedback** | What visitors said about NovaBot, good and bad |
| **Booking system** (`/admin/connections`) | Google and Stripe for bookings and recent booking emails |
| **Links** (`/admin/links`) | The master list: every address with a live check, **What's changed**, and **everything the suite can do**. Edited here as JSON |

<p align="center">
  <img src="docs/media/admin-links.jpg" alt="The admin Links page: What's changed, grouped by day and app, each change with what, why and better because" width="100%"><br>
  <sub>The Links page's changelog (sample entries).</sub>
</p>

The master list is kept in the database (`settings`), never in the code, because the code
is public. Portal's Nova Agent sheet reads the same list from `/app/api/links`
(`src/links.js`).

## The back office

Behind Nova Agent's panels (on Nova Desk at the studio, and Nova Phone on the go), this Worker
keeps the studio's business running. **Anything an AI drafts waits for an admin to approve
it**: who can do what is decided in the routes, whatever any AI says.

| Part | What it does | Where |
|---|---|---|
| **Money and the Invoicer** | Invoices, payments against them and expenses. Each invoice has four stages (deposit due, balance due, overdue, paid) as a branded page to print or save as a PDF, with a short email and a Monzo link ready to pay | `src/money.js`, `src/invoicer.js` |
| **Contracts** | Written from the studio's templates, changed by hand or in words ("change the payment terms to 60 days"). Every change is a version. Signed on Nova's own signing page or through Dropbox Sign, and nothing is sent until an admin presses Send | `src/contracts.js`, `src/contracts-templates.js` |
| **Inbox and live chat** | Enquiries sorted like support tickets, a spam filter and saved replies. Staff can take over a website chat, and NovaBot steps aside | `src/inbox.js`, `src/livechat.js` |
| **Outreach** | One-to-one emails, newsletters to fans and clients, and the **Funnel**: first emails to people in music, sent slowly from the studio's Gmail. **Aria**, the social media manager, plans and writes posts | `src/outreach.js`, `src/campaigns.js`, `src/funnel.js`, `src/aria.js` |
| **Social and fans** | Facebook and Instagram posts after an admin approves them, and the fan sign-up page (`/join`) with an email to confirm | `src/social.js`, `src/fans.js` |
| **Email** | Every Nova email can go from the studio's Gmail (`MAIL_VIA=gmail`). If Gmail can't send, the caller is told; nothing waits silently in a queue | `src/google/gmail.js`, `src/enquiries.js` |
| **Status and routes** | `/status`: a public page, no sign-in and no personal data, saying whether each part of Nova works right now. **Nova Routes** (`/routes/`, admins only, on the VPS) shows every exchange at a glance, so a bottleneck shows at once, with a digest at 08:00, 13:00 and 18:00 | `src/status.js`, `vps/routes/` |
| **Today in music** | The ten most-played songs across twelve big markets for Nova Agent's front page, from Apple Music's charts or the iTunes Store when Apple Music turns it away | `src/music-world.js` |

## Index: the memory engine

<p align="center">
  <img src="docs/media/nova-index.jpg" alt="Index: counts of studio, staff and customer files, files waiting to approve, and studio files with their facts" width="100%"><br>
  <sub>Index, browsing the suite's memory (sample data).</sub>
</p>

`src/memory/` is one shared memory for Nova Agent. Nova Agent's Index panel (copied in at
`/app/memory/`) is the window onto it; NovaBot, Portal and Nova Agent read and add to it.

**How it's kept.** Small files of one-line facts, one file per subject, in D1 (never in
git). Each line is tagged: `[stated]` said directly, `[observed]` seen in bookings or
behaviour, `[inferred]` a pattern. Files stay small (about 3 KB; a condense pass tidies
them), and at most about 800 tokens of memory go into any one prompt.

**Scopes, and who sees what.** The caller's role decides, never what it asks for.

| Scope | Holds | Read by | Written by |
|---|---|---|---|
| `studio` | The studio's shared facts: people, topics, areas | Staff, Nova Agent, Portal members | Staff, Nova Agent |
| `staff` | Each staff member's own partition | Staff, Nova Agent; a Portal member sees only their own | Staff, Nova Agent, the member themself |
| `customer` | One file per client (their email, or the chat until it's known) | Staff; NovaBot on the website sees only *that* customer's file | Staff (website facts wait for approval) |

**What it learns, and when.** Always in the background, never while someone waits:

- **Portal's staff chats**: facts are saved straight away (staff are trusted).
- **Website chats**: the every-minute job reads a chat once it's been quiet for 10 minutes
  (or every 20 messages), two chats a run. Facts about clients go into an **approval
  queue** in Index instead of being saved.
- **Nova Agent**: hands over conversation chunks with `POST /memory/extract`.

Each pass asks a small model for **durable** facts only ("would this still be true and
useful in three months?"), and folds them into the file: a new line on the same subject
replaces the old one rather than contradicting it. Writes carry a version token, so two
apps can't overwrite each other.

**Privacy.** Card numbers, bank details, sort codes, National Insurance and passport
numbers and passwords are refused at the door. Nothing is learned while a visitor waits.
The website only ever sees the public studio file and that customer's own file, and client
facts need a person to approve them.

<details>
<summary><b>The API</b></summary>

For Nova Agent (`Authorization: Bearer <AGENT_NOVA_KEY>`):

| Route | Does |
|---|---|
| `GET /memory/context?scope=&owner_id=&q=` | The files that matter for this turn, as text |
| `GET /memory/file?scope=&owner_id=&path=` | One file and its version token |
| `PUT /memory/file` | Write a file (`if_version: "new"` or the token; 409 with the current file on a clash) |
| `POST /memory/extract` | Hand over a conversation chunk; learned in the background (202) |
| `GET /memory/index?scope=` | The listing (no bodies) |

For Portal and Index (signed in), under `/app/api/memory/`: `index`, `file`
(GET/PUT/DELETE), `pending`, `pending/:id` (approve or reject, optionally with an edited
fact), and `stats`.

</details>

## Portal: one sign-in for the suite

<table>
  <tr>
    <td width="50%"><img src="docs/media/portal-signin.jpg" alt="Portal's sign-in page: email and password" width="100%"><br><sub>Sign in once for every Nova app.</sub></td>
    <td width="50%"><img src="docs/media/portal-crew.jpg" alt="The crew page: each staff member with a planet badge, role and status" width="100%"><br><sub>The crew, each with their own planet (sample people).</sub></td>
  </tr>
</table>

`src/portal/` signs people in once for Portal, Index and the admin pages. The
pages are Nova Agent's Portal panel (`web/portal` in Nova Agent's repo), copied in at build time
(see [the build step](#the-build-step)); this Worker serves them at `/portal/` and runs the API.

- **Accounts.** Everyone has their own (`staff` table): a readable id like `dana`, an
  email, a display name, a role and a status (active, invited or switched off). The first
  admin is set up with the studio's current password.
- **Invites.** An admin invites someone by email and gets a link that works once, for 7
  days. Only a hash of its token is stored. The new person chooses a password and is
  signed in.
- **Passwords.** PBKDF2-SHA256 with 100,000 rounds and a random salt for each person; a
  few tries a minute at most per address.
- **Sessions.** A random token in an httpOnly, Secure cookie for 30 days (or an app token,
  `Authorization: Bearer nsess_…`, for native apps). Only its SHA-256 is stored, and
  signing out deletes it, so it stops working everywhere at once.
- **Roles.** `admin` (everything, including the crew and the admin pages) or `staff`.
  A staff member who isn't an admin sees the studio's memory and their own partition of
  Index.
- **Planets.** Every person gets a planet, drawn fresh from their seed by the planet
  generator: `GET /staff/:id/planet.svg?size=&animate=1`. It's their avatar across the
  suite.
- **One sign-in.** There's no shared password any more: Portal, Index, the admin pages and
  every other panel take a Portal sign-in.

<details>
<summary><b>The API</b></summary>

| Route | Does |
|---|---|
| `POST /auth/login` | `{ email, password, client? }` → session cookie (or an app token) |
| `POST /auth/logout` | Ends this session everywhere |
| `GET /auth/me` | Who's signed in (every app starts with this) |
| `GET /auth/status` | `{ setupNeeded }` |
| `POST /auth/setup` | The first admin, proven with the studio's current password |
| `GET /auth/invite?token=` / `POST /auth/invite/accept` | Who an invite is for; choose a password |
| `GET /staff`, `POST /staff` | Admins: everyone; invite someone |
| `POST /staff/:id/invite` | Admins: a fresh invite link |
| `GET /staff/:id`, `PATCH /staff/:id` | A profile; change it (admins: role and status too) |
| `GET /staff/:id/planet.svg` | The planet badge |
| `GET /staff/:id/index` | That person's Index view |

Changes from a browser must come from this site (the Origin header).

</details>

## How it works

```mermaid
flowchart LR
    V[Website visitor] -->|chat widget| W
    S[Staff · Portal<br/>Index] --> W
    C[Nova Club app] -->|/club/busy| W
    subgraph W[Nova Bot · Cloudflare Worker]
      R[Routes · src/index.js] --> CL[Claude]
      R --> DB[(D1 database)]
      R --> AI[Workers AI<br/>voice]
      R --> MEM[Memory engine<br/>src/memory]
      R --> PO[Sign-in<br/>src/portal]
    end
    NA[Nova Agent<br/>studio PC] -->|quests,<br/>memory| W
    W -->|Web Push| S
    W -->|bookings| G[Google Calendar · Gmail · Stripe]
```

- **One Worker** serves the widget, the chat API, Portal, Index, the
  admin pages, webhooks and a once-a-minute cron (holds let go, reminders, Google, and
  reading website chats for memory).
- **D1** holds enquiries, chat logs (90 days), referral codes, notifications, settings,
  the memory files, staff accounts and sessions, and the bookings (`migrations/`).
- **Secrets** live in Cloudflare (`wrangler secret put`), never in the code.

## Run it locally (sandbox)

You need [Node.js](https://nodejs.org) 20 or newer. No Cloudflare, Claude, Google or
Stripe account is needed.

```sh
git clone https://github.com/tuniveza/nova-bot.git
cd nova-bot
npm install
npm run sandbox:setup   # creates .dev.vars from the example, and a local database
npm run sandbox         # starts it at http://localhost:8787
```

Open <http://localhost:8787>: a pretend website with the chat widget on it.

<p align="center">
  <img src="docs/media/sandbox.jpg" alt="The sandbox's pretend studio website with a stand-in reply in the chat" width="720"><br>
  <sub>The sandbox: a pretend studio site, with clearly labelled stand-in replies when no AI key is set.</sub>
</p>

- **Everything stays on your computer.** The sandbox has its own local database and
  can't reach any live Nova Bot, database or calendar.
- **Without an AI key**, NovaBot gives clearly labelled stand-in replies, so you can try
  the widget, enquiries, Portal and the admin pages for free.
- **For real answers**, put your own Claude API key
  ([console.anthropic.com](https://console.anthropic.com)) in `.dev.vars` as
  `ANTHROPIC_API_KEY=...` and restart. That uses your own Anthropic account.
- **Admin pages and Portal**: <http://localhost:8787/admin> and
  <http://localhost:8787/portal/>; set up the first admin with the password in `.dev.vars` (`sandbox`).
- **The booking card** works offline in the sandbox: no Google key means the "calendar"
  is the local bookings table; no Stripe key means a local stand-in checkout.
- **Voice**: speech uses your browser's own voice; the microphone needs Workers AI, so
  it isn't available in the sandbox.

`.dev.vars` is in `.gitignore`: your keys never get committed.

## The build step

Nova Agent's page and panels live in Nova Agent's repo (`na/web`). They're served from here
online, so they share this Worker's sign-in. Before every deploy or local run, wrangler's build
step (`"build": { "command": "node scripts/sync-apps.mjs" }`) copies them in:

| From (Nova Agent) | To | What |
|---|---|---|
| `web/agent/` | `public/agent/`, `public/visualizer.html` and the top-level manifest and `sw.js` | Nova Agent's own page, its icons and the Visualizer |
| `web/portal/` | `public/portal/` | Portal |
| `web/portal/old-app-address/` | `public/app/` | What phones that installed Portal from `/app/` still use: its push helper and icons |
| `web/index/` | `public/app/memory/` | Index |
| `web/calendar/`, `web/notes/` | `public/calendar/`, `public/notes/` | Calendar and Notes |
| `web/quests/`, `web/board/`, `web/console/` | `public/quests/`, `public/board/`, `public/console/` | Quests, Board and Console (online, through the link to the studio PC) |
| `web/observatory/`, `web/lossless/` | `public/observatory/`, `public/lossless/`, `src/lossless/` | Observatory, and Lossless audio's page and signalling |
| `web/invoicer/`, `web/contracts/` | `public/invoicer/`, `public/contracts/` | The Invoicer and Contracts |
| `web/fixer/`, `web/computer/`, `web/nova-fixer/` | `public/fixer/`, `public/computer/`, `public/nova-fixer/` | The Fixer, Computer (the VPS at a glance) and Nova Fixer (admins only) |
| `web/phone/` | `public/phone/` | Nova Phone, the mobile version |
| `web/shared/` | `public/shared/` | Themes, sounds, the badge and the Manual |
| `web/portal/planet/` | `src/portal/planet/` | The planet generator (also draws `planet.svg`) |

Nova Agent is expected at `../../na`; `NOVA_AGENT_DIR` points elsewhere. Most page copies
are left out of this repo (`.gitignore`). Nova Phone, Nova Fixer, the planet generator and
Lossless audio's signalling are kept, so the project still builds and tests on its own.

**Addresses**: Portal at `/portal/`, Index at `/app/memory/`. Portal's old pages (`/app/`,
`/app/?view=alerts` and so on) redirect to Portal (`src/index.js`, `movedPage`); its API
(`/app/api/`) and the files in `public/app/` stay. The addresses the panels had for a day
(`/studio/`, `/crew/`, `/index/`) redirect too.

## Configuration

Everything secret is a **Wrangler secret** (`npx wrangler secret put NAME`), or a line in
`.dev.vars` for local runs. Names only; values never belong in the repository.

| Name | Needed for |
|---|---|
| `ANTHROPIC_API_KEY` | Claude answers and memory (required live) |
| `ADMIN_PASSWORD` | Only proves it's you when setting up the very first Portal admin |
| `AGENT_NOVA_KEY` | Nova Agent's routes (`/nova-agent/*`; `/memory/*`), and its online link (`/nova-agent/link`, the AgentLink Durable Object in `src/agent-relay.js`: Nova Agent's chat, Missions, Quests, Calendar and Visualizer online, through the studio PC) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Phone notifications (Web Push) |
| `MAIL_API_URL`, `MAIL_KEY`, `ENQUIRY_EMAIL_TO`, `ENQUIRY_EMAIL_FROM` | Emailing through the studio's own mail server on the VPS (enquiries, replies, invoices, newsletters), when `MAIL_VIA` isn't `gmail` |
| `VOICE_URL`, `VOICE_KEY` | Optional: the VPS's own voice service (a British voice, Whisper) for speaking and listening, instead of Workers AI |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: Admin → Google keeps the same key without them (Notes' Google Docs, Calendar and Gmail for bookings; Google is never a way to sign in, Portal is) |
| `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID`, `GOOGLE_ACCOUNT` | Optional overrides; normally set by "Connect Google" on `/admin/connections` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Bookings: deposits and payments |
| `MAIL_VIA` | `gmail` sends every Nova email from the studio's Gmail |
| `DROPBOX_SIGN_API_KEY` | Optional: contracts signed through Dropbox Sign |
| `META_PAGE_ID`, `META_PAGE_TOKEN`, `META_IG_USER_ID` | Optional: Facebook and Instagram posts |

Plain variables (in `wrangler.jsonc` or `--var`): `PUBLIC_URL`, `SANDBOX`.

Bindings in `wrangler.jsonc`: `DB` (D1), `AI` (Workers AI), `CHAT_LIMIT`, `VOICE_LIMIT` and
`CLUB_LIMIT` (rate limits), static assets from `public/`, the build step, and a cron
trigger every minute.

More detail lives alongside this file:
[README-ENQUIRIES.md](README-ENQUIRIES.md) (enquiries, booking links, free times, chat log),
[README-REFERRALS.md](README-REFERRALS.md) (referral codes),
[README-SQUARESPACE.md](README-SQUARESPACE.md) (adding the widget to a Squarespace site) and
[PRIVACY-POLICY-NOVABOT.md](PRIVACY-POLICY-NOVABOT.md) (privacy policy wording).

## Bookings: Nova Bot's own booking system

`src/nova/` is the booking system:

- **Booking page** at `/book`, with the studio's **Google Calendar** as the diary,
  confirmation emails from the studio's **Gmail**, and deposits through **Stripe**.
- **Customer pages**: each customer gets a page to pay, move or cancel.
- **Staff tools** in Portal: cancel, move, refund and send payment links. A change an AI
  suggests (Nova Agent, or Portal's staff chat) waits in Portal → Approvals
  (`src/booking-actions.js`, `src/nova/booking-changes.js`).
- **The client list** follows every booking (`src/clients.js`), and Nova Club's Tap to Pay
  can take a payment for a booking (`src/nova/club-terminal.js`).

<details>
<summary><b>Setting it up</b></summary>

1. **Google:** in Nova Agent, Admin → Google walks through it a step at a time (Google
   Cloud's pages open from buttons, with copy buttons for every address to paste), then takes
   the key and has a **Connect Google** button. The same key gives Notes its Google Docs and
   Contracts their Docs (Google is never a way to sign in; Portal is). (Setting `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as
   secrets still works, and wins.)
2. **Stripe:** `npx wrangler secret put STRIPE_SECRET_KEY` (use a `sk_test_…` key to try
   it). Add a webhook endpoint `https://<worker>/stripe/webhook` with the events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded` and
   `checkout.session.expired`, and save its signing secret as `STRIPE_WEBHOOK_SECRET`.
3. **Database:** `npx wrangler d1 migrations apply novabot --remote`.
4. **Deploy,** then on `/admin/connections`: press **Send a test email**, and try a booking
   in Admin → Test booking.

Sessions, prices and rules (opening hours, 50% deposit, 48-hour cancellation) are in
`src/nova/studio.js`.

</details>

## Tests

```sh
npm test            # watch mode
npx vitest run      # once
```

About 900 tests across 63 files, fully offline: they run inside the Workers runtime
(`@cloudflare/vitest-plugin`) with a local database and fake versions of Claude, Google,
Stripe and the mail server (`test/fakes.js`). Every key in `vitest.config.mjs` is a
test-only stand-in. `test/switch.spec.js` tests the VPS pass-through. The memory engine and
Portal have their own (`test/memory.spec.js`, `test/portal.spec.js`).

## Deploying your own copy

1. Log in to Cloudflare: `npx wrangler login`.
2. Create the database: `npx wrangler d1 create novabot`, put its `database_id` in
   `wrangler.jsonc`, then `npx wrangler d1 migrations apply novabot --remote`.
3. Add the secrets you need from [Configuration](#configuration), at least
   `ANTHROPIC_API_KEY` and `ADMIN_PASSWORD`.
4. Swap Novacane's details for your own:
   - `src/index.js`: `BOOKING_LINK`, `ENQUIRY_LINK`, `WHATSAPP_NUMBER`, `WHATSAPP_LINK`,
     `ALLOWED_ORIGINS`, and the studio information in `STUDIO_INFO`
   - `src/nova/studio.js` and `src/nova/booking.js` (`LIVE_URL`) for bookings
   - `public/novabot.js`: `LIVE_WORKER_URL`, `BOOKING_LINK`, `PRIVACY_LINK`
5. Deploy with `npm run deploy` (the build step copies Nova Agent's page and panels in), then
   add the widget to your website (see [README-SQUARESPACE.md](README-SQUARESPACE.md)).
6. Open `/portal/` to set up the first admin with the studio password, then invite the team.

## Project layout

```
public/novabot.js, novabot.css   the chat widget (served by the Worker)
public/agent, portal, app, …     Nova Agent's page and panels, copied in at build time
public/portal/                   Portal (not in git)
  app.js, app.css                  the tabs, the smart calendar, alerts, voice, pings
  suite.js                         Nova Agent sheet, All links, What's changed
  options.js                       Options
  sw.js                            notifications with the app closed
public/shared/                   themes.js/.css (six themes and your own), ambient.js, sfx.js
public/app/                      Portal's old address: its push helper and icons
  memory/                          Index (not in git)
public/phone/                    Nova Phone, the mobile version
src/index.js                     the Worker: chat, voice, routes, NovaBot's instructions
src/app-page.js                  Portal's staff API (/app/api/*, from Portal's old address)
src/portal-ask.js                Ask Nova: questions about bookings, enquiries and alerts
src/admin.js                     the admin pages
src/links.js                     the master list: links, features, changelog
src/memory/                      the memory engine (store, extract, routes)
src/portal/                      Portal: sign-in, sessions, staff, planets
src/booking-actions.js           Approvals: booking changes an AI suggests and an admin approves
src/agent-nova.js                check-ins, quests, alerts and read-only tools for Nova Agent
src/enquiries.js                 enquiries, enquiry emails, chat log
src/push.js                      notifications and the Alerts tab
src/clients.js                   the client list
src/referrals.js                 referral codes and the "Did anyone refer you?" page
src/feedback.js                  what visitors said about NovaBot
src/uk-time.js                   UK time helpers
src/nova/                        the booking system (Google Calendar, Gmail, Stripe), Nova Club's
                                 busy times and Tap to Pay
src/fonts/                       Saira, Geist Mono and Source Code Pro (SIL OFL)
migrations/                      D1 tables
test/                            Vitest tests and fakes
scripts/sync-apps.mjs            the build step: copies Index and Portal in
scripts/sandbox-setup.mjs        sandbox setup
docs/media/                      README images (all sample data)
```

## Works with Nova Agent

| Project | What it is |
|---|---|
| [nova-agent](https://github.com/tuniveza/nova-agent) | The studio's one app: chat, Missions and Quests, and every panel (Portal, Calendar, Notes, Index, Observatory, Lossless audio). On the studio PC, and online from here for phones |
| **[nova-bot](https://github.com/tuniveza/nova-bot)** | This repo: NovaBot on the website, and the back end behind Nova Agent (sign-in, push, bookings, the memory engine, jobs) |
| [nova-club](https://github.com/tuniveza/nova-club) | Members' Android app that shows the studio's busy times |

## Licence

All rights reserved — Novacane Studios. The bundled fonts in `src/fonts/` keep their own
SIL Open Font Licence (see the `OFL.txt` files).
