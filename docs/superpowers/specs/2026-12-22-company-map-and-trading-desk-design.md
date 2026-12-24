# Company map and paper trading desk: design

Date: 2026-12-22. Status: approved in conversation ("Crypto, ga door"). Phase 2 module after the Excel export.

## Intent

Trevino runs Black Division as a one-person business (eenmanszaak). Agents do the work per department; he
decides. The layout follows the example he gave:

- the tools the company runs on, at the top;
- Claude in the middle, reading all of it;
- departments around it;
- one knowledge base underneath that every agent reads.

Each agent does one job and has one written workflow. Anything that reaches a client goes through approval
on the phone, and at 07:00 there is one page that covers every department.

The trading part of the company is a paper trading desk with the six agents Trevino gave: Entry, Scalper,
Hedge, Risk, Exit and News. It practises on crypto (BTC and ETH in euros) with fake money.

## Goals

1. A company register.
   - Eight departments: Sales, Deals, Marketing, Klant, Operatie, Backoffice, Intelligence and Trading
     (papier).
   - About five agents per department. Each agent has one job sentence, one written workflow, a trigger, the
     tools it may read, an approval flag, a status and an on/off switch.
2. The company tools row: inbox, CRM, calendar, team chat, payments, books, files and calls. Each tool has
   an honest status: connected, built in-house, or not connected.
3. A shared knowledge base with these kinds: FAQ, SOP, pricing (price book), brand voice, policy and contract.
   The website chatbot reads only what may be shown to customers.
4. A "Bedrijf" page in the portal and the app: the map, then a department, then an agent and its workflow.
5. A working paper trading desk.
   - The six agents run on live public market data, with €10,000 of fake money.
   - Fees and spread are realistic.
   - Risk has a veto.
   - Every trade has a written reason.
   - The page shows equity, positions, the trade log and the news status.
6. The 07:00 report gets a section per department. Trading reports paper profit or loss, trades per agent,
   Risk halts and loud-news periods.

## Non-goals (later modules)

- Real implementations of the Sales, Deals, Marketing, Operatie, Backoffice and Intelligence agents. In this
  module they get their workflow written and status "workflow klaar" or "wacht op tool". Later modules fill
  them in one department at a time, starting with documents/contracts (Deals and Backoffice), then
  analyst/upkeep (Intelligence and Operatie).
- Connecting external tools (Gmail, Google Calendar, Mollie, Moneybird, telephony). Trevino does the
  logins; the map shows them as "niet gekoppeld".
- The premium visual redesign, the 3D department map and the scroll film. That is its own project (see the
  separate redesign design). This module ships the map as a functional page in the current theme, and the
  redesign swaps in the 3D version.
- KDP, media and dropshipping departments.

## Anti-goals: things that count as failure even if they work

- **Any path to real money.**
  - No broker integration, no API-key fields and no order endpoint of any exchange.
  - The trading code may only call Kraken's public market-data endpoints and the configured RSS feeds.
  - A test enforces this allowlist.
- **Paper results that look better than reality.** A fill that ignores the spread, a fee left out, or a
  stop filled at a better price than the candle allowed all count. Fills use the real bid/ask and the
  configured fee.
- **Predictions, signals for Trevino to follow, or investment advice.**
  - The page and the report describe what the paper agents did. They don't recommend trades.
  - Every trading screen and report section says "Papier, geen echt geld, geen advies".
- **Padding the register to look like the example.** No agent without a real job.
- **The chatbot quoting internal SOPs, contracts or prices meant only for staff.** The public knowledge
  filter prevents it.

## Constraints

- **Stack and theme.** Use the existing stack: Laravel 13 (MVC, Sanctum, Pest), FastAPI agents (pytest),
  React 19 + Vite web (Vitest) and Expo SDK 58 app (Jest). Keep the current dark theme until the redesign.
- **Security.** OWASP rules as before:
  - every write behind a `can:` ability;
  - form requests validate input;
  - no secrets in the repo;
  - service endpoints behind `X-Service-Token`.
- **Abilities.** Add a new ability, `manage-agents`, for director and owner. It allows switching agents on
  and off, editing workflows and resetting the paper account. Viewers can read everything.
- **Legitimacy check.** Every trading strategy is vetted before it runs (MVP design §10.1). The six agents
  were vetted on 2026-12-22. Verdict: a legitimate, common role split with no manipulation, allowed on paper
  only. Two changes were made for honest results, below.
- **Tests.** Test first; every part ships with tests. The smoke test grows by the company and trading steps.

## Approaches

The approach was picked in the conversation. The alternatives considered:

| Approach | Trade-off |
| --- | --- |
| **A. Register in Laravel, trading engine in the Python agents service, paper ledger in Laravel tables (chosen)** | Fits the existing split: Laravel owns business records and permissions, Python runs the agents. One more service endpoint group. |
| B. Everything trading-related in Python with its own SQLite | Fewer endpoints, but a second database the portal cannot read, and it breaks "Laravel is the source of truth". |
| C. Register as markdown files in the repo, read at boot | Easy to edit in an editor, but Trevino cannot switch agents or edit workflows from the phone. Two sources of truth. |

## Design

### 1. Data model (Laravel)

| Table | Columns |
| --- | --- |
| `departments` | id, `key` (sales, deals, marketing, customer, operations, backoffice, intelligence, trading; unique), `name` (Dutch label), `mission` (one line), `sort` |
| `agents` | id, department_id, `key` (unique slug, e.g. `trading.entry`), `name`, `job` (one sentence, max 160 characters), `trigger` (short text, e.g. "elke minuut", "nieuw formulier"), `tools` (json list of tool keys), `needs_approval` (bool), `status` (`running` \| `ready` \| `needs_tool`), `enabled` (bool, default true), `workflow` (markdown, max 5000), `last_run_at` (nullable), timestamps |
| `company_tools` | id, `key` (inbox, crm, calendar, chat, payments, books, files, calls), `name`, `status` (`connected` \| `internal` \| `not_connected`), `note` |
| `knowledge_entries` | existing table; add `contract` to `CATEGORIES` |
| `paper_accounts` | id, `name`, `currency` (EUR), `starting_equity` (decimal 14,2), `cash` (decimal 14,2), `halted_until` (nullable datetime), `reset_at`, timestamps. One row in this module. |
| `paper_positions` | id, account_id, `pair` (BTC/EUR \| ETH/EUR), `side` (long \| short), `agent` (agent key), `size` (decimal 18,8), `entry_price`, `stop_price`, `target_price` (nullable), `exit_price` (nullable), `fees` (decimal 14,4), `pnl` (nullable, after fees), `status` (open \| closed), `open_reason`, `close_reason` (nullable), `opened_at`, `closed_at` (nullable). Index on (account_id, status). |
| `paper_equity_points` | id, account_id, `at`, `equity`. One per 5 minutes, for the equity curve; pruned after 90 days. |

- Seeders hold the full catalogue: 8 departments, 41 agents and 8 tools, in one data file
  (`database/seeders/data/company.php`).
- Seeding is idempotent: upsert on `key`. It never overwrites a workflow that Trevino edited, so it updates
  `workflow` only while `updated_at == created_at`.

### 2. Agent catalogue

Statuses as they ship in this module:

- R = running
- W = workflow written, not running yet (`ready`)
- T = waits for a tool (`needs_tool`)
- ✓ = needs approval

| Department | Agents (job) |
| --- | --- |
| Sales | Prospector: builds a list of local businesses from public sources (T, needs web search). Scorer: scores fit (sector, website without chat, reviews about reachability) (W). Opener: writes the first email ✓ (W). Demo: builds a demo knowledge base from the prospect's public site (W). Logger: logs every touch in the CRM (W). |
| Deals | Scheduler: books the demo (T, calendar). Proposer: writes the proposal from the price book ✓ (W). Follower: follows up after 3, 7 and 14 days ✓ (W). Contract: fills the agreement and processing agreement from the contract templates ✓ (W). Pipeline: flags deals that stall (W). |
| Marketing | Hook: writes hooks (W). Caption: writes captions ✓ (W). Planner: plans the post calendar (W). Case: turns before/after numbers into a case post, only with client consent ✓ (W). Brand guard: checks every outgoing text against brand voice (W). |
| Klant | Tracker, Predictor, Commander: the existing chat and form team (R). Triage: sorts client tickets from the form inbox (W). Pulse: flags client accounts that go quiet (W). |
| Operatie | Kickoff: runs the onboarding checklist per new client (W). Loader: imports a client's FAQ and prices into the knowledge base ✓ (W). Status: writes the weekly status update for a client ✓ (W). Upkeep: runs health checks on queue, failed jobs, disk and dependency audits (W). Mover: runs data exports and moves (W, uses the Excel export). |
| Backoffice | Invoicer: drafts an invoice from a won deal ✓ (W). Collector: sends a reminder for an open invoice ✓ (W). Budget: tracks costs such as model usage and hosting (W). Bookkeeper: books transactions (T, books). Archivist: enforces retention and the GDPR clean-up (R, the existing prune command). |
| Intelligence | Analyst: writes the weekly KPI analysis (W). Profiler: researches a company and contact before a call (T, web search). Pricer: compares competitor prices (T, web search). Watcher: follows competitors and the market (T, web search). Vetter: runs the legitimacy check on every new strategy or idea (W, checklist from §10.1). |
| Trading (papier) | Entry, Scalper, Hedge, Risk, Exit, News (R, see §4). |

- Each workflow is markdown with these sections: *Doel*, *Wanneer*, *Leest*, *Stappen*, *Grenzen*
  (what it must never do), *Output*, and *Goedkeuring* (whether its output waits for Trevino).
- Workflows are written in Dutch, one page or less.

### 3. API

**Owner endpoints** (Sanctum; reading for every role):

- `GET /api/company` returns:
  - tools, each with its status;
  - departments, each with the agent count per status and how many agents are enabled;
  - knowledge-base counts per category;
  - pending approvals per department.
- `GET /api/departments/{key}` returns the department and its agents. The workflow is left out of this
  list.
- `GET /api/agents/{key}` returns the agent with its workflow, plus its last 20 events from `agent_events`
  where `agent = key`.
- `PATCH /api/agents/{key}` (`can:manage-agents`) changes `enabled` and/or `workflow`, and logs
  `agent.updated`.
- `GET /api/trading` returns:
  - the account: cash, equity, starting equity, P&L today and total, halted state;
  - open positions with unrealised P&L;
  - the last 50 closed positions;
  - the equity curve for 7 days;
  - news status: quiet or loud, since when, and the last 5 headlines;
  - Risk status: daily loss used against the limit, exposure against the cap;
  - the enabled state of the six agents.
- `POST /api/trading/reset` (`can:manage-agents`, throttle 3/hour) closes everything at the last price,
  resets to €10,000 and logs `trading.reset`.

**Service endpoints** (`X-Service-Token`):

- `GET /api/service/agents` returns key, enabled and status for every agent. The Python side asks for it
  every minute and skips disabled agents.
- `GET /api/service/knowledge?audience=public` returns only faq, pricing and policy. That is what the chatbot
  reads. Without the parameter, all active entries are returned, for internal agents.
- `GET /api/service/trading/state` returns the account plus open positions.
- `POST /api/service/trading/positions` opens a position. Validated: pair in the allowlist, size > 0, a stop
  is required, and the side is consistent with the stop. Rejected when the account is halted.
- `PATCH /api/service/trading/positions/{id}` moves the stop, or closes the position with an exit price and
  reason.
- `POST /api/service/trading/equity` records an equity point.
- `POST /api/service/trading/halt` sets `halted_until`.

Every service write also logs an `agent_events` row with the agent key, so the activity feed and the agent
page show what happened.

### 4. Paper trading desk (Python, `departments/trading/`)

**Market data**

- `feed.py`
  - Candles: Kraken public OHLC (`/0/public/OHLC`, pairs XBTEUR and ETHEUR, interval 1).
  - Prices for fills: the public Ticker (`/0/public/Ticker`) gives the real best bid and ask.
  - No account or key is needed.
  - It keeps a rolling 720 candles per pair in memory, reloaded from Kraken on start.
  - It builds 5-minute candles from 1-minute ones.
- Allowlist: `api.kraken.com/0/public/*` plus the RSS feeds in settings. Any other host raises. This is
  tested.
- `news.py`
  - Reads two public RSS feeds every 5 minutes (configurable; default CoinDesk and Cointelegraph).
  - The tape is **loud** when, within the last 60 minutes (30 for a price jump since 2026-12-24, see
    `docs/trading-rule-study.md`), either:
    - a headline contains a high-impact term (hack, exploit, SEC, ETF, liquidation, halt, outage, ban,
      bankrupt, delist); or
    - the 1-minute range of BTC exceeds 3× its 60-minute median.
  - Otherwise it is **quiet**.
  - It reports a change of state as an event. It doesn't predict anything.

**Fills and costs**

- Buy at the ask and sell at the bid.
- Fee: 0.25% of the notional per side (`TRADING_FEE_RATE`, configurable). Fees come off P&L.
- A stop fills at the stop price, or at the candle open if the open gapped past it. Never better.

**The engine runs once a minute, after each new candle.** The order is fixed, so Risk always acts first.

1. **Risk.** Risk has a veto over every other agent.
   - It closes positions whose stop was touched (by the candle's low for a long, high for a short).
   - Once a position is +1R in profit, it moves the stop to break-even.
   - Before any entry it enforces these limits:
     - a trade may risk at most 1% of equity;
     - total open notional may be at most 50% of equity;
     - at most 2 open positions per pair per agent;
     - after a 3% daily loss (realised plus unrealised against the start of the day, Europe/Amsterdam), new
       entries halt until the next day;
     - no new entries while News says loud (exits and stops still run).
2. **Exit.** It takes profit when momentum stalls: the position is at least +0.5R and the EMA(9) slope on
   5-minute candles has turned against it for 2 candles in a row. It also closes at +2R (target).
3. **News** updates the quiet/loud state (on its own 5-minute timer; the engine reads its state).
4. **Entry.** On 5-minute candles, it opens long when EMA(20) crosses above EMA(50) and RSI(14) is between 50
   and 70, and short on the mirror image. Shorts are simulated; that is labelled in the UI.
   - Stop: 1.5×ATR(14) from entry.
   - Size: 1% of equity divided by the stop distance.
   - Reason text, e.g.: "EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR".
5. **Scalper.** On 1-minute candles, it buys a close below the lower Bollinger band (20, 2) when the 5-minute
   EMA(50) slopes up (mirror for short).
   - Target: the middle band. Stop: 0.5×ATR(14).
   - **Cost gate:** it trades only when the expected move to target is at least 3× the round-trip cost
     (2 × fee + spread).
   - At most 3 open scalps and 6 new scalps per hour, only while the tape is quiet.
   - At the default fee it will rarely trade. That is a finding the page shows ("kosten te hoog voor
     scalpen"), not a bug.
6. **Hedge.** Taking the opposite side on the same pair only pays spread twice. So Hedge watches the
   **combined directional exposure** of BTC and ETH, counting ETH at its 30-day correlation to BTC (default
   0.8).
   - When the net long or short exposure is above 30% of equity, it opens a position on the **other** pair,
     in the opposite direction.
   - The hedge is sized to bring net exposure back to 15%.
   - It closes its hedge when the net exposure falls below 10%.
   - It never hedges on the same pair.
7. **Equity.** An equity point is recorded every 5 minutes.

**Backtest.**

- `python -m blackdivision.departments.trading.backtest --pair XBTEUR --interval 5` runs the same engine
  over the candles Kraken returns (up to 720).
- It prints trades, fees, P&L and maximum drawdown.
- It is meant for checking rules. It doesn't promise anything about the future.

**Scheduling.** The agents service starts the engine loop in the FastAPI lifespan, when
`TRADING_ENABLED=true`. The default is false in tests and true in `.env.example`. `/health` reports the loop
state.

### 5. Morning report

- `ReportService` builds sections per department. A department with nothing to report is left out.
- **Klant**: today's lines (unchanged).
- **Trading (papier)**:
  - equity, P&L of the last 24 h and in total;
  - trades per agent, with win/loss count;
  - fees paid;
  - Risk halts and loud-news periods.
- **Operatie** and **Backoffice**: Archivist prune counts.
- **Bedrijf**:
  - agents switched off;
  - workflows edited in the last 24 h;
  - pending approvals per department.
- Every trading section ends with "Papier, geen echt geld, geen advies".

### 6. Screens (current theme; the redesign replaces the look later)

**Portal:**

- **Bedrijf**: the map as rows.
  - the tools row, with status chips;
  - "Claude" in the middle, showing provider and budget use today;
  - eight department tiles, each with agent counts by status and pending approvals;
  - the knowledge-base strip, with counts per kind.
- Tap a department to see its agent list (name, job, trigger, status, approval flag, on/off switch for
  `manage-agents`).
- Tap an agent to see its workflow (rendered markdown; editable for `manage-agents`) and its recent events.
- **Trading**: a red-bordered "PAPIER" banner, then:
  - equity and P&L tiles, and the equity curve (existing chart components);
  - open positions (pair, side, agent, entry, stop, unrealised P&L) and the trade log with reasons;
  - news status with the last headlines;
  - the Risk meter: daily loss against 3%, exposure against 50%;
  - agent switches, and a reset button behind a confirmation.

**App:** the same two screens, read-first. Switches appear only for `manage-agents`.

The nav gets "Bedrijf" and "Trading" in both.

### 7. Tests (must exist; written first)

**Pest:**

- The register endpoints: reading per role, and PATCH only for `manage-agents`.
- The seeder:
  - 8 departments, 41 agents;
  - every job is ≤ 160 characters and one sentence;
  - every workflow has all 7 section headings;
  - the seeder keeps an edited workflow.
- The public knowledge filter.
- Trading service validation: pair allowlist, a stop is required, halted rejects entries.
- The reset endpoint.
- The report sections.

**pytest:**

- Fills at bid/ask with fees.
- Stops: a gapped stop fills at the open.
- Risk: veto by limit, daily-halt arithmetic, break-even move, no entries when loud.
- Exit on stall and at the target.
- The Entry signal on a fixture series.
- The Scalper cost gate: it blocks at a 0.25% fee and passes at 0.01%.
- Hedge: other pair only, sizing to 15%, close below 10%.
- News: loud on a term, loud on a range spike, quiet otherwise.
- The network allowlist: a non-Kraken host raises.
- A disabled agent is skipped.
- Determinism on fixture candles; there are no live calls in tests.

**Vitest and Jest:** Bedrijf and Trading pages render from fixtures. The switch is hidden for viewers, the
reset asks for confirmation, and the PAPIER banner is always present.

**Smoke test** (new steps):

- `/api/company` has 8 departments;
- toggle an agent as owner;
- `/api/trading` returns an account of €10,000 after reset;
- service: open a position with no stop is rejected;
- open a valid paper position, close it, and P&L includes fees.

## Decisions after the builder check (2026-12-22; these override earlier sections where they differ)

**1. Prices for marks.**

- The engine posts a snapshot every minute to `POST /api/service/trading/snapshot`:
  `{marks:{pair:price}, news:{state,since,headlines}, risk:{daily_loss_used,exposure}}`.
- Laravel caches it for 10 minutes and uses it for:
  - unrealised P&L and equity;
  - the news block;
  - the Risk meter;
  - the closing price on reset.
- With no snapshot, marks fall back to the entry price, and news and risk are `null`.

**2. Money math.**

- Python picks the fill price (bid/ask) and the fee, and sends both.
- Laravel does all ledger arithmetic in PHP, with bcmath or brick/math:
  - `gross = (exit-entry)*size` for long, `(entry-exit)*size` for short;
  - `cash += gross - fee_close`;
  - `pnl = gross - fee_open - fee_close`;
  - on open, `cash -= fee_open`.
- Shorts use P&L-only (margin-style) accounting: no sale proceeds are credited and no collateral is held.
  `equity = cash + Σ unrealised`.

**3. Hedge, Risk and Exit.**

- Hedge positions get a stop at 2×ATR(14) on 5-minute candles. Risk triggers that stop.
- Their size follows the exposure rule, not the 1% rule.
- Risk caps new non-hedge positions at 50% gross notional. It allows a hedge only when it lowers the net
  exposure and keeps gross notional at or below 100% of equity.
- Exit's stall and +2R rules and the break-even move don't apply to hedges. Hedge closes them itself below
  10%.

**4. Agent names.**

- The slug is the name agents already use: `tracker`, `predictor`, `commander`, and new slugs such as
  `risk`.
- `agent_events.agent` and `actions.proposed_by` keep holding the slug. There is no rename and no history
  migration.
- Pending approvals per department = pending actions whose `proposed_by` is the slug of one of that
  department's agents.
- `api` and `owner` events belong to no department.

**5. Locked agents.**

- New column `agents.locked` (bool). Locked agents can't be switched off; the switch is shown greyed out with
  "vergrendeld: veiligheid" or "vergrendeld: wettelijk".
- Locked: Tracker, Predictor and Commander (the website chat must keep answering), Risk and News (safety),
  and Archivist (GDPR clean-up).
- `PATCH enabled=false` on a locked agent returns 422.

**6. The morning report.**

- The Commander LLM text stays first.
- Laravel then appends fixed sections it builds itself (Trading (papier), Bedrijf, Archief), so the
  disclaimer line is guaranteed.
- `blackdivision:prune` now records an `archive.pruned` event with its counts, so the report can read them.

**7. Getting the catalogue to production.**

- A new idempotent command, `php artisan blackdivision:sync-company`, writes the 8 departments, 41 agents,
  8 tools and the one paper account. The same code also runs from `CompanySeeder`.
- The command goes on the release checklist in `docs/otap.md` and into the smoke CI job.
- New column `agents.workflow_edited_at`, set by PATCH only when the workflow text changes. The sync
  overwrites the workflow only while it is null.
- The sync updates name, job, trigger, tools, needs_approval, status and locked. It never touches `enabled`
  or an edited workflow.

**8. News state.** It is carried by the snapshot (see 1). Each quiet/loud change is also an `agent_events`
row (`trading.news_loud` / `trading.news_quiet`, headline in the payload).

**9. The Claude tile.** It shows `agents_total`, `agents_enabled` and `agents_running` from the register.
Provider and budget come later, from the agents service `/health`.

**10. Correlation.** Fixed at 0.8 (`TRADING_CORRELATION`, configurable) in this module. It is not computed.

**11. Backtest.**

- It runs on 1-minute candles (Kraken interval 1, at most 720 = 12 hours) and resamples to 5 minutes
  inside.
- All agents run except the News headline part: there is no headline history, so only the range-spike rule
  applies.
- Fills use the candle close ± half a spread (`TRADING_BACKTEST_SPREAD`, default 0.0005). Fees are as live.
- The output prints these assumptions above the results.

**12. Reset.**

- Nothing is deleted.
- Open positions are closed (reason `reset`), cash goes back to 10,000 and `reset_at` is set.
- "Total", the trade log and the equity curve only count from `reset_at`. Older rows stay for the audit
  trail.

**Smaller points.**

- The equity curve needs a new line-chart component (`web/src/portal/charts/LineChart.tsx`). Only `Ring`
  and `StackedColumns` exist.
- The customer team gets its own knowledge base with audience `public`. Internal agents in later modules use
  the full base.
- The redesign design doc is written once Trevino approves the redesign proposal.

## Left to the builder

- Copy of the workflows, within the 7-section frame.
- Exact chart styling, and the empty states.
- The pagination size for the trade log.
- How the Python loop recovers from a Kraken error: skip the minute, log `trading.feed_error`, and back off
  up to 5 minutes.

## Calls I made (Trevino can overrule)

- About five agents per department (41 in total), instead of the example's 14 to 24.
- Agent names in English (as Tracker/Predictor/Commander); department names and UI in Dutch.
- `manage-agents` for director and owner.
- €10,000 fake starting money.
- A 0.25% fee per side.
- Kraken as the public data source.
- CoinDesk and Cointelegraph as the RSS feeds.
- Shorts allowed on paper, labelled as simulated.
- The indicator rules for Entry, Scalper and Exit as written in §4.
