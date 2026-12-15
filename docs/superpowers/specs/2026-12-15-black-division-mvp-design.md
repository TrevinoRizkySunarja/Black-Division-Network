# Black Division — MVP design (core + customer-service chatbot)

Date: 2026-12-15 · Status: approved by Trevino (2026-12-15) · Name: Black Division · Repo: https://github.com/TrevinoRizkySunarja/Black-Division-Network (public)

## 1. Intent and why

Trevino runs a registered eenmanszaak and wants a side income next to their jobs. Black Division is a
small "AI company": a team of agents that does the work, while a human approves anything that
reaches a customer. The idea comes from a reel (skilltreeos) that maps a company as agents
around one shared knowledge base, with phone approvals and a one-page 7:00 report.

The first sellable piece is an **AI customer-service chatbot for small businesses**, run by
three agents, with a portal and a phone app for the owner. He can sell this as a service
through their eenmanszaak. The repo is also a portfolio piece, so it must look and read like a
well-kept open-source project.

Success for this MVP:
- A demo business website where a visitor chats with the bot and fills in a contact form.
- The bot answers from the business's own knowledge base, and hands off when it should not answer.
- The owner sees and approves agent proposals in a web portal **and** in a phone app.
- Every morning at 07:00 a one-page report of the last 24 hours exists.
- Everything runs locally with one README, and all test suites pass, without paid API calls.

## 2. Goals, non-goals, anti-goals

Goals
- Three agents (Tracker, Predictor, Commander) that message each other over a shared bus and
  use one shared tool registry.
- Customer chatbot grounded in a knowledge base, with handoff and an approval queue.
- Contact form with consent, stored and followed up through the approval queue.
- Owner clients: React web portal and React Native (Expo) app on one Laravel API.
- Morning report.
- Monorepo with README, `.env.example` files, tests, CI, and a business model canvas document.

Non-goals (later modules, not in this MVP)
- Trading research/paper trading, KDP books, image/video generation, dropshipping, idea
  generation, an "engineering team" of bug-fixing agents.
- Multi-tenant SaaS (one install serves one business in this MVP).
- Payments/billing, push notifications, real hosting/deployment, vector database.
- Real hosting of the services (the code goes to the public GitHub repo; running it online is later).

Anti-goals (a failure even if it "works")
- The bot promises things that are not in the knowledge base (prices, refunds, deadlines).
- An email or other message reaches a customer without the owner's approval.
- Secrets or real customer data committed to the repo.
- Copying the reel's brand, or looking like the Nasdaq company with the same name.
- Tests that need a paid API key or internet to pass.

## 3. Constraints

- Machine: Windows 11, PHP 8.4 + Composer via Herd, Node 24. **Python is not installed**;
  Trevino installs Python 3.12 themself (`winget install Python.Python.3.12`). No Docker, no Ollama.
- Name: Black Division (renamed from "Zeta Network", which is taken by Nasdaq: ZNB). No conflicting company
  found; the closest is a Star Citizen gaming group. Branding lives in one config value per app so a rename stays cheap.
- **The repo is public.** No secrets, no real customer data, no real client names in code, seeds,
  tests, fixtures or commit history. Only `.env.example` files with placeholders are committed.
- AVG/GDPR: contact form and chat collect personal data → explicit consent checkbox, privacy
  text on the demo site, and a retention setting (default: delete chat logs and contact
  submissions after 90 days via a scheduled command). Selling to a client later needs a
  verwerkersovereenkomst; noted in docs, not built.
- Nothing leaves the machine by default: Laravel mail driver is `log` until Trevino configures SMTP.
- LLM: provider is swappable. Default Claude API (key in `.env`, set by Trevino). A built-in
  deterministic **FakeProvider** is used by all tests and by the demo when no key is set.

## 4. Approaches considered

- **A. Laravel as the hub, agents as a separate Python (FastAPI) service, talking over HTTP.**
  Chosen by Trevino. Clear ownership: Laravel owns the database, auth, and all
  customer/owner-facing endpoints; Python owns agent logic. Each part is testable alone.
  Cost: two runtimes to start locally; Python must be installed.
- B. Python does everything, Laravel only reads the same database. Rejected: two programs
  owning one schema breaks on migrations.
- C. Everything in Laravel (PHP agents). Rejected: runs today without Python, but Trevino asked
  for Python agents and agent tooling is Python-first.

Trevino also asked to include React Native in this MVP, and to put everything in the existing public repo Black-Division-Network.

## 5. Architecture

```
 visitor ── web/ demo site + chat widget + contact form ─┐
 owner  ── web/ portal (React)  ─────────────────────────┤──► api/ (Laravel, owns DB) ──HTTP──► agents/ (FastAPI)
 owner  ── mobile/ (Expo app) ───────────────────────────┘          ▲                            │
                                                                     └──── callbacks (HTTP) ─────┘
```

Monorepo layout:

```
Black-Division-Network/
  agents/   Python 3.12, FastAPI, pytest
  api/      Laravel 12, Sanctum, Pest
  web/      React + Vite + TypeScript, Vitest  (portal + demo site + embeddable widget)
  mobile/   Expo (React Native, TypeScript), jest-expo
  docs/     architecture, business-model-canvas.md, privacy/AVG notes, specs
  .github/workflows/ci.yml
  README.md, .editorconfig, .gitignore
```

### 5.1 api/ (Laravel) — owns all data

Database: SQLite in dev (MySQL works via `.env`). Tables:
- `users` — owner accounts (seeded one demo owner).
- `knowledge_entries` — title, body, category (`faq`, `sop`, `pricing`, `brand_voice`, `policy`), active flag.
- `conversations` / `chat_messages` — visitor session id, role (`visitor`/`bot`/`owner`), text, timestamps.
- `contact_submissions` — name, email, message, consent_at, status.
- `actions` (approval queue) — type (`email_reply`, `chat_handoff`, `kb_suggestion`), payload
  JSON, proposed_by (agent name), reason, status (`pending`/`approved`/`rejected`/`done`), decided_by, decided_at.
- `agent_events` — append-only log the agents post (who, what, when) for the report and portal.
- `reports` — date, markdown body.

Endpoints:
- Public (rate-limited, CORS for the demo origin): `POST /api/chat`, `POST /api/contact`,
  `GET /api/widget/config`.
- Owner (Sanctum): auth, CRUD knowledge entries, list conversations/submissions/events,
  list + approve/reject actions, list/read reports.
- Service (shared secret header `X-Service-Token`): `GET /api/service/knowledge`,
  `GET /api/service/events`, `GET /api/service/conversations/{id}`,
  `POST /api/service/actions`, `POST /api/service/events`.
- Approving an `email_reply` sends the mail through Laravel Mail (log driver by default) and marks the action `done`.
- Scheduler: `blackdivision:morning-report` at 07:00 (asks agents for a report, stores it);
  `blackdivision:prune` daily (retention).

Auth choice (builder may adjust): web portal uses Sanctum SPA cookie auth through the Vite dev
proxy (same origin); mobile uses Sanctum personal access tokens stored in Expo SecureStore.

### 5.2 agents/ (Python, FastAPI)

- **Message bus**: in-process async pub/sub. A message has `id, sender, recipient|topic, type,
  payload, created_at`. Every message is also mirrored to Laravel as an `agent_event`.
- **Tool registry**: one registry; each tool has name, description, JSON-schema input and a
  function. Each agent gets an allow-list of tools. Tools: `kb_search`, `get_conversation`,
  `propose_action`, `log_event`, `summarise_events`.
- **Knowledge search**: BM25 over knowledge entries fetched from Laravel (cached, refreshed on
  a short TTL). No embeddings in the MVP.
- **LLM layer**: `LLMProvider` interface → `AnthropicProvider` (model from env, default a
  small/cheap Claude model for chat) and `FakeProvider` (deterministic, offline).
- **Agents** (one job each):
  - **Tracker** — takes in every incoming event (chat message, contact submission), normalises
    it, logs it, and spots repeats (same question 3+ times in 7 days → tells Commander).
  - **Predictor** — scores each customer message: intent, urgency, sentiment, and whether the
    knowledge base can answer it (retrieval score + LLM check). Returns a confidence 0–1 and risk flags.
  - **Commander** — decides and acts: answers, hands off, or proposes an action; writes the
    morning report from the event log.
- Endpoints: `POST /v1/chat`, `POST /v1/contact`, `POST /v1/report`, `GET /health`. Laravel calls
  these synchronously for chat (timeout 20 s → fallback "we'll get back to you" + handoff).

### 5.3 Chat rules (the core business logic)

1. Tracker logs the message → Predictor scores it → Commander decides.
2. **Auto-answer** only when: knowledge-base match above threshold, Predictor confidence ≥ 0.7
   (configurable), and no risk flag. The answer may only use retrieved entries and must not
   state prices, refunds, deadlines or legal claims that are not literally in them.
3. **Handoff** otherwise, or when flagged (`complaint`, `refund`, `personal_data`, `legal`,
   `angry`, `asks_for_human`): the bot says a person will follow up, and Commander creates a
   `chat_handoff` action with a suggested reply for the owner.
4. Repeated unanswered questions → Commander proposes a `kb_suggestion` (new FAQ entry draft).
5. Contact form → Tracker logs → Commander drafts an `email_reply` action. **Emails always need approval.**

### 5.4 web/ (React + Vite + TypeScript)

- `/demo` — a fictional business site (generic, own branding) with the chat widget, a contact
  form with consent checkbox and privacy text, and "how to reach us" contact instructions.
- `/portal` — login, approval inbox (approve/reject with reason), conversations, contact
  submissions, knowledge base editor, reports, agent activity feed.
- Widget is also built as a standalone embeddable `widget.js` (`<script data-key=...>`) so it can
  go on a client's site later.
- Design: clean "premium SaaS" look via the website-design-flow skill; avoid copying any brand.

### 5.5 mobile/ (Expo, React Native)

The owner's phone: login, approval inbox (approve/reject), action detail with the conversation
behind it, today's morning report, agent activity. Pull-to-refresh, no push notifications in the
MVP (needs an Expo account; later). API base URL from env/config.

### 5.6 Repo quality

README with: one-line pitch, architecture diagram (Mermaid), features, quickstart for Windows
(Herd + Python + Node), how to run each app, how tests run, roadmap of later modules,
disclaimer on the name. `.env.example` in `api/`, `agents/`, `web/`, `mobile/`. CI workflow runs
pytest, Pest, Vitest, and mobile tests + `tsc`. No licence file yet (all rights reserved) until
Trevino decides. `docs/business-model-canvas.md` with the nine blocks for the chatbot-service business.

## 6. Decided by Trevino

- MVP scope: core agents + customer-service chatbot.
- Approach A (Laravel hub + Python agent service), plus React Native in the MVP.
- Hard limits: no outward action (repo, KDP, accounts, sending) without their explicit yes; Trevino did give that yes for pushing to the Black-Division-Network repo.

## 7. Calls made by the designer (correctable)

- Mobile app's job = the owner's approval inbox + morning report (fits the reel's "approve from your phone").
- Web portal is a React SPA on the Laravel API (not Blade/Inertia), so web and mobile share one API.
- Single business per install; multi-tenant later.
- Live chat answers go out automatically only under the rules in 5.3; everything else goes through approval.
- BM25 retrieval, no vector DB. Default LLM: Claude API, small model for chat; FakeProvider in tests.
- Retention default 90 days. Mail driver `log` by default. No licence yet.
- Local location: `C:\Users\serve\Development\BD-Business`, remote = the public repo above.

Settled after the builder review (designer's calls, correctable):
- **Owners**: one install = one business; one or more owner accounts, all equal, no roles. In the
  MVP the owner is Trevino (demo business). The widget key is one value per install from `.env`;
  `GET /api/widget/config` checks it, and CORS only allows the origins listed in `.env`.
- **Agents**: event-driven on the bus, but the chat path uses request/reply over that bus
  (Commander asks Tracker and Predictor and awaits their replies with a timeout), so it behaves like
  a pipeline and is testable. Python keeps no business data: it reads history from Laravel through
  extra service endpoints `GET /api/service/events?since=` and `GET /api/service/conversations/{id}`.
- **Grounding check** (makes the anti-goal testable): after the LLM writes an answer, a deterministic
  check requires every number, amount, percentage and date in it to appear literally in the retrieved
  entries. If one does not, the answer is dropped and the chat becomes a handoff.
- **AnthropicProvider** is built and unit-tested with mocked HTTP. It is not called live in tests;
  a live smoke test runs only when Trevino sets a key.
- **Morning report**: Laravel's scheduler calls `/v1/report` at 07:00 Europe/Amsterdam (`schedule:work`
  in dev) and stores the result. The portal and app have a "generate now" button.
- **Mobile**: LAN only (Expo Go reaches Laravel on the PC's LAN IP, `php artisan serve --host=0.0.0.0`);
  the README explains it. A tunnel is for later.
- **Handoff reply (decided by Trevino: "email, chatbot en forms")**: on handoff the widget shows a
  short in-chat form (name, email, consent checkbox). The owner's approved reply is sent by email
  and also appears in the chat while the widget is open (the widget polls every 10 s, only while
  a handoff is pending). Contact-form submissions are answered the same way: by email after approval.
  Reading an inbound mailbox (customers emailing in) is not in the MVP.
- **Cost cap**: at most 30 visitor messages per chat session and 500 LLM calls per day (both in `.env`).
  Above that the bot answers with a handoff, without calling the LLM.

## 8. Left to the builder

Exact package choices within the named stacks, folder structure inside each app, UI component
library, BM25 implementation, prompt wording, exact thresholds (configurable), seed content for
the demo business, CI matrix details.

## 9. Verification (what "done" means)

- `pytest` (agents): bus, tool registry permissions, Predictor scoring with FakeProvider, Commander
  rules (auto-answer vs handoff for each flag), report generation.
- Pest (api): chat endpoint with the agent service faked, contact validation + consent, approval
  flow (approve sends mail to log, reject does not), service-token protection, prune command.
- Vitest (web): widget send/receive, contact form validation, inbox approve/reject.
- mobile: jest-expo tests for the inbox screen + `tsc --noEmit`.
- Manual: run all three servers locally, chat on `/demo` in the built-in browser, see a handoff
  appear in the portal, approve it. The mobile app on a real phone (Expo Go) is **not** verifiable
  by Claude; Trevino checks that themself.

## 10. Added by Trevino during the build (2026-12-15)

Trevino asked for "everything on it": downloadable contract documents, a form inbox, rights/permissions,
management of agents per department, a board of directors (directie) view, Excel sheets, a data-analyst
agent and upkeep, a hub board with live stats (columns, charts, progress circles), a clean MVC database,
and OWASP Top 10 compliance.

How it is handled:
- **Now, inside this MVP:** OWASP Top 10 hardening as its own task (security headers, login throttling,
  access checks, dependency audits in CI, `docs/security.md` mapping every OWASP item to a measure and a
  test). Laravel's MVC structure (models, controllers, form requests, services) is already the pattern.
- **Phase 2 (its own design + plan, after the MVP is green and pushed):**
  1. Roles and permissions (owner, director, manager, viewer) and a "directie" view.
  2. Departments with their own agents (start: Customer, Back office, Intelligence), each with on/off,
     limits and an activity log.
  3. Hub board: live KPI tiles, column (kanban) view of actions, charts and progress circles.
  4. Documents: contract and template library (PDF/DOCX download), generated from templates.
  5. Form inbox: every form (contact, handoff, future forms) in one inbox with status and assignment.
  6. Excel export/import (XLSX) for conversations, submissions, actions and KPIs.
  7. Data-analyst agent: weekly analysis and trends into the hub board; upkeep agent: health checks,
     failed jobs, retention, dependency updates as approval actions.

### 10.1 Trading module rule: strategy vetting (2026-12-15)
Every strategy that enters the trading-research module is first checked for legitimacy, and only then
backtested and paper-traded. It is rejected outright if it depends on: rug pulls or "bundling" token launches,
pump-and-dump, wash trading, front-running/insider info, referral/"comment X for the link" funnels, or
screenshots of balances as proof. Checked and **rejected**: Instagram reel by kanisher6 (DfQ-P0MtU6S):
on-screen "just be evil / by cheating", wallet screenshot as proof, comments describe bundle-and-rug memecoins
(market manipulation and fraud; illegal in the EU under MiCA and Dutch criminal law). Not built into the product.

### 10.2 Roles and permissions moved into the MVP (2026-12-15, Trevino)
Roles `viewer` (reads everything), `manager` (+ approve/reject actions, edit knowledge), `director` (+ generate
reports), `owner` (+ team and role management). Enforced in Laravel with one Gate per ability
(`User::ABILITIES`) on the routes; `/api/me` returns role + abilities so the portal and app hide what a role
may not do. New accounts default to `viewer`; the last owner cannot be demoted; new passwords need 12+
characters with letters and numbers. Agents have their own least-privilege tool grants per department.

### 10.3 No fictional demo business (2026-12-15, Trevino)
The fictional bike shop is gone. The website in `web/` is Black Division's own site (dark night-ops style);
its chat widget and contact form run on the agents with Black Division's own knowledge base, so prospects
try the product on the company site. The widget bundle (`widget.js`) is what goes on client sites.
