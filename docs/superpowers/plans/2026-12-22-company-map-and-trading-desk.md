# Company map and paper trading desk: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** turn Black Division into a company register (8 departments, 41 agents, 8 tools and a knowledge base
with 6 kinds) with a Bedrijf map in the portal and the app. Add a working paper trading desk: six agents
trading BTC/EUR and ETH/EUR with fake money.

**Architecture:**

- Laravel owns the register, permissions and the paper ledger (accounts, positions, equity points). It shows
  them through owner and service endpoints.
- The Python agents service runs the trading engine. It reads public Kraken data and RSS, decides in a fixed
  order (Risk → Exit → News → Entry → Scalper → Hedge), and writes every decision to the ledger through the
  service API.
- Web and app read the owner endpoints.

**Tech stack:**

- Laravel 13 / PHP 8.4 / Pest
- FastAPI / Python 3.15 / httpx / pytest
- React 19 + Vite + Vitest
- Expo SDK 58 + Jest (RNTL v14)

**Spec:** `docs/superpowers/specs/2026-12-22-company-map-and-trading-desk-design.md`. Read it fully before any
task.

## Global constraints

**Copy, labels and naming**

- UI copy is in Dutch. Code, comments and docs are in English.
- This exact text appears on every trading screen and in every trading report section:
  `Papier, geen echt geld, geen advies`.
- Agent keys are `<department>.<slug>`. Slugs are unique across the whole company, so `Action.proposed_by`
  and `AgentEvent.agent` hold the slug (e.g. `commander`, `risk`).
- Department keys: `sales, deals, marketing, customer, operations, backoffice, intelligence, trading`.
  Dutch names: `Sales, Deals, Marketing, Klant, Operatie, Backoffice, Intelligence, Trading (papier)`.
- Tool keys: `inbox, crm, calendar, chat, payments, books, files, calls`.
- Tool statuses: `connected | internal | not_connected`.
- Agent statuses: `running | ready | needs_tool`.
- Knowledge categories: `faq, sop, pricing, brand_voice, policy, contract`. The public audience gets only
  `faq, pricing, policy`.

**Permissions**

- New ability `manage-agents`, for director and owner only.

**Trading network allowlist**

- URLs starting with `https://api.kraken.com/0/public/`, plus the URLs in `TRADING_RSS_FEEDS`. Anything else
  raises `BlockedHost`.

**Trading numbers**

| Setting | Value |
| --- | --- |
| Starting equity | 10000.00 EUR |
| Fee rate per side | 0.0025 |
| Risk per trade | 0.01 of equity |
| Maximum exposure | 0.50 of equity |
| Daily loss halt | 0.03 |
| Open positions per pair per agent | at most 2 |

**Indicators**

- Entry: EMA 20/50 on 5-minute candles, RSI(14) between 50 and 70 (mirror for short), stop 1.5×ATR(14).
- Exit: at least +0.5R and the EMA(9) slope against the position for 2 candles, or at +2R.
- Scalper:
  - Bollinger (20, 2) on 1-minute candles, target the middle band, stop 0.5×ATR(14);
  - cost gate: the move to target must be ≥ 3 × (2×fee + spread);
  - at most 3 open scalps and 6 new scalps per hour;
  - only while the tape is quiet.
- Hedge:
  - correlation 0.8;
  - opens when net exposure is above 0.30, sizes back to 0.15, closes below 0.10;
  - only on the other pair.
- News:
  - loud for 60 minutes after a term hit, or after a 1-minute BTC range above 3× its 60-minute median;
  - terms: hack, exploit, SEC, ETF, liquidation, halt, outage, ban, bankrupt, delist.

**Ledger math**

- Fill at the ask to open long or close short. Fill at the bid to open short or close long.
- On open: `cash -= fee_open`.
- On close:
  - `gross = (exit-entry)*size` for long, `(entry-exit)*size` for short;
  - `cash += gross - fee_close`;
  - `pnl = gross - fee_open - fee_close`.
- `equity = cash + Σ unrealised`.

**Process**

- Tests come first in every task.
- Subagents never commit, push, switch branches or touch files outside their task. The controller commits per
  task.

**Commands**

| Part | Command |
| --- | --- |
| API | `export PATH="/c/Users/serve/.config/herd/bin/php84:$PATH"; cd api; php vendor/bin/pest --filter=<Name>` (output is JSON; check `"result"`) |
| Agents | `cd agents; .venv/Scripts/python -m pytest -q <path>` |
| Web | `cd web; npx vitest run <path>`, `npx tsc --noEmit -p tsconfig.app.json` |
| Mobile | `cd mobile; npx jest --ci <path>`, `npx tsc --noEmit` |

## Rulings made while planning (deviations from the spec)

The spec section "Decisions after the builder check" is binding, and wins wherever it differs from the earlier spec sections. Its points 1-12 are folded into the tasks below.


- **The "Claude" centre tile** shows `agents_total`, `agents_enabled` and `agents_running` from the register,
  not provider and budget. Laravel cannot see the agents service's budget. The provider name can come later
  from `/health`.
- **New endpoint `POST /api/service/trading/snapshot`.**
  - The engine posts `{marks:{pair:price}, news:{state,since,headlines}, risk:{daily_loss_used,exposure}}`
    every minute.
  - Laravel caches it for 10 minutes (`Cache` key `trading.snapshot`). It uses it for unrealised P&L,
    `GET /api/trading`, and the closing price on reset.
  - Without it, the owner endpoint cannot show marks, news or Risk. When the cache is empty, marks fall back
    to the entry price, and news and risk are `null`.
- **Stale data.** When the newest candle of a pair is older than 3 minutes, the engine opens nothing on that
  pair. Risk still manages stops with the last quote.

## Review focus

1. **Kraken fails or returns stale or empty candles.** No new entries on that pair. Risk still runs. An event
   `trading.feed_error` is logged once per outage, not every minute. Tests: Task 7
   `test_stale_feed_blocks_entries_not_stops`, `test_feed_error_logged_once`.
2. **Risk and Exit (or Hedge) both want to close the same position in one tick.** It is closed once, with
   Risk's reason. Test: Task 8 `test_position_closed_once_per_tick`.
3. **Reset during a tick.** The service returns 409 for an update to a position that is no longer open. The
   engine reloads state and carries on. Tests: Task 4 `closing a closed position returns 409`; Task 8
   `test_conflict_reloads_state`.
4. **An agent is switched off while its positions are open.** It opens nothing new, but Risk still moves and
   triggers its stops, and Exit still closes them. Test: Task 8
   `test_disabled_agent_positions_still_protected`.
5. **The day boundary for the 3% halt.** It uses Europe/Amsterdam midnight, including the DST change. Test:
   Task 6 `test_day_start_uses_amsterdam_midnight_across_dst`.

---

## Swarm layout (what runs in parallel)

| Wave | Tasks |
| --- | --- |
| 1 | T1 (API register) · T2 (catalogue copy) · T3 (API trading ledger) · T5 (Python feed, guard, indicators, fills) · T6 (Python Risk, Exit, Entry, Scalper, Hedge, News) |
| 2 | T4 (API company and agent endpoints, after T1 and T2) · T7 (Python client and engine, after T5 and T6, using T3's contract) · T9 (web, against the JSON shapes below) · T10 (mobile, same) |
| 3 | T8 (engine loop, backtest, health) · T11 (report sections) · T12 (smoke test, docs, env) |

The tasks share no files. The JSON shapes below are the contract between waves.

### JSON contract

```jsonc
// GET /api/company
{
  "tools": [{"key": "inbox", "name": "Inbox", "status": "internal", "note": "Chat en formulieren"}],
  "claude": {"agents_total": 41, "agents_enabled": 41, "agents_running": 10},
  "departments": [{"key": "sales", "name": "Sales", "mission": "...", "total": 5, "enabled": 5,
                   "status": {"running": 0, "ready": 4, "needs_tool": 1}, "pending_approvals": 0}],
  "knowledge": {"faq": 12, "sop": 0, "pricing": 2, "brand_voice": 1, "policy": 1, "contract": 0}
}

// GET /api/departments/{key}
{
  "department": {"key": "trading", "name": "Trading (papier)", "mission": "..."},
  "agents": [{"key": "trading.entry", "slug": "entry", "name": "Entry", "job": "...", "trigger": "...",
              "tools": [], "needs_approval": false, "status": "running", "enabled": true,
              "last_run_at": null}]
}

// GET /api/agents/{key}  (agent = list fields + "department" + "workflow")
{
  "agent": {"...": "...", "department": "trading", "workflow": "## Doel\n..."},
  "events": [{"id": 1, "type": "trading.opened", "summary": "...", "created_at": "..."}]
}

// GET /api/trading  (money values are strings with 2 decimals; prices and sizes are strings)
{
  "account": {"currency": "EUR", "starting_equity": "10000.00", "cash": "...", "equity": "...",
              "pnl_today": "...", "pnl_total": "...", "halted_until": null},
  "positions_open": [{"id": 1, "pair": "BTC/EUR", "side": "long", "agent": "entry", "size": "...",
                      "entry_price": "...", "stop_price": "...", "target_price": null,
                      "mark_price": "...", "unrealised_pnl": "...", "fees": "...",
                      "open_reason": "...", "opened_at": "..."}],
  "positions_closed": [{"...": "...", "exit_price": "...", "pnl": "...", "close_reason": "...",
                        "closed_at": "..."}],
  "equity_curve": [{"at": "...", "equity": "..."}],
  "news": {"state": "quiet", "since": "...", "headlines": [{"title": "...", "url": "...", "at": "..."}]},
  "risk": {"daily_loss_used": 0.012, "daily_loss_limit": 0.03, "exposure": 0.21, "exposure_cap": 0.5},
  "agents": [{"key": "trading.entry", "name": "Entry", "enabled": true}],
  "disclaimer": "Papier, geen echt geld, geen advies"
}
```

---

### Task 1: register schema, models and the `manage-agents` ability (API)

**Files:**

- Create:
  - migrations `create_departments_table`, `create_agents_table`, `create_company_tools_table`;
  - `app/Models/{Department,Agent,CompanyTool}.php`;
  - `database/seeders/CompanySeeder.php`.
- Modify:
  - `app/Models/User.php` (ABILITIES);
  - `app/Providers/AppServiceProvider.php` (gate list);
  - `app/Models/KnowledgeEntry.php` (CATEGORIES + `contract`; `public const PUBLIC_CATEGORIES = ['faq','pricing','policy']`);
  - `database/seeders/DatabaseSeeder.php` (call CompanySeeder).
- Test: `tests/Feature/CompanyRegisterTest.php`, `tests/Feature/RolesTest.php`.

**Interfaces:**

- Also adds columns `agents.locked` (bool) and `agents.workflow_edited_at` (nullable datetime), and the idempotent command `php artisan blackdivision:sync-company` (`app/Console/Commands/SyncCompany.php`). `CompanySeeder` calls the same `App\Services\Company\CompanySync::run()`, which also creates the paper account if it is missing.
- Produces:
  - `Department hasMany Agent`;
  - `Agent belongsTo Department`, casts `tools`→array, `needs_approval`/`enabled`→bool, `last_run_at`→datetime;
  - `Agent::slug(): string` (the part after the dot).
- Consumes: the data file of Task 2, `database/seeders/data/company.php`, which returns
  `['tools'=>[...], 'departments'=>[['key','name','mission','sort','agents'=>[['slug','name','job','trigger','tools','needs_approval','status','workflow']]]]]`.

- [ ] **Step 1: write the failing tests.** CompanyRegisterTest:
  - `seeds 8 departments, 41 agents and 8 tools`;
  - `every agent job is one sentence of at most 160 characters` (no `. ` inside, ends with `.`);
  - `every workflow has the seven headings` (`## Doel`, `## Wanneer`, `## Leest`, `## Stappen`, `## Grenzen`, `## Output`, `## Goedkeuring`);
  - `slugs are unique across the company`;
  - `sync keeps a workflow that has workflow_edited_at set`;
  - `sync updates an unedited workflow even after an enabled toggle`;
  - `sync never changes enabled`;
  - `locked agents are tracker, predictor, commander, risk, news, archivist`;
  - `sync-company command is idempotent` (run it twice and the counts stay the same).

  RolesTest: `manage-agents is granted to director and owner only`.
- [ ] **Step 2: run** `--filter=CompanyRegisterTest`. Expected: FAIL (tables missing).
- [ ] **Step 3: implement** the migrations per spec §1 (`key` unique, `agents.department_id` FK cascade, `status` string with an app-level enum check).
  - Use `CompanySeeder::run()`, which upserts by `key`.
  - It writes `workflow` only when the agent is new or `updated_at == created_at`.
  - Add the ability to `User::ABILITIES['director']` and `['owner']`, and to the gate list.
- [ ] **Step 4: run** both filters. Expected: PASS once Task 2's data file exists. Until then, use a
  2-department fixture data file in the test via the `config('blackdivision.company_data')` path override:
  add the key `company_data => database_path('seeders/data/company.php')` to `config/blackdivision.php`.
- [ ] **Step 5: the controller commits.**

### Task 2: catalogue copy, all 41 agents (API data file only)

**Files:** create `api/database/seeders/data/company.php`.

- [ ] **Step 1:** write the file in the shape given in Task 1. Tools: inbox `internal` ("Chat en formulieren
  van de website"), and every other tool `not_connected`, except crm `internal` and files `internal`. Both are
  built in later modules; their note says "Wordt in de app gebouwd".
- [ ] **Step 2:** the departments, slugs, names, jobs and statuses exactly as in spec §2. The Dutch `job`
  sentences carry the meaning of the spec's English text. Slugs:
  - Sales: prospector, scorer, opener, demo, logger
  - Deals: scheduler, proposer, follower, contract, pipeline
  - Marketing: hook, caption, planner, case, brandguard
  - Customer: tracker, predictor, commander, triage, pulse
  - Operations: kickoff, loader, statusupdate, upkeep, mover
  - Backoffice: invoicer, collector, budget, bookkeeper, archivist
  - Intelligence: analyst, profiler, pricer, watcher, vetter
  - Trading: entry, scalper, hedge, risk, exit, news
- [ ] **Step 3:** every workflow is in Dutch, at most about 40 lines, and has the 7 headings in order.
  - *Grenzen* always names what the agent must never do.
  - For all trading agents: "nooit echte orders; alleen papier".
  - For Opener, Proposer and the other client-facing agents: "niets verstuurd zonder goedkeuring".
  - The trading workflows state the exact rules and numbers from Global constraints.
- [ ] **Step 4: verify** with `php -l database/seeders/data/company.php` and the Task 1 tests. Expected:
  PASS.

### Task 3: paper ledger, service side (API)

**Files:**

- Create:
  - migrations `create_paper_accounts_table`, `create_paper_positions_table`, `create_paper_equity_points_table`;
  - `app/Models/{PaperAccount,PaperPosition,PaperEquityPoint}.php`;
  - `app/Services/Trading/Ledger.php`;
  - `app/Http/Controllers/Service/TradingController.php`;
  - `app/Http/Requests/Service/{OpenPositionRequest,UpdatePositionRequest}.php`.
- Modify: `routes/api.php` (service group), `database/seeders/DatabaseSeeder.php` (one account, 10000.00).
- Test: `tests/Feature/TradingServiceTest.php`.

**Interfaces:**

- `Ledger::account(): PaperAccount`, firstOrCreate with starting 10000.00.
- `Ledger::open(array $data): PaperPosition` throws `AccountHalted`.
- `Ledger::moveStop(PaperPosition $p, string $stop): PaperPosition`.
- `Ledger::close(PaperPosition $p, string $exit, string $fee, string $reason): PaperPosition` throws
  `PositionNotOpen`. Runs in a DB transaction and uses the ledger math.
- `Ledger::equity(array $marks): string`.
- Routes (service):
  - `GET trading/state` returns `{account, positions_open}`;
  - `POST trading/positions` returns 201 `{id}`;
  - `PATCH trading/positions/{id}` with `{stop_price}` or `{exit_price, fee, reason}`;
  - `POST trading/equity` with `{equity}`;
  - `POST trading/halt` with `{until, reason}`;
  - `POST trading/snapshot` with `{marks, news, risk}`, cached under `trading.snapshot` for 10 minutes.
- Every write logs an `AgentEvent`: agent = slug, type `trading.opened` / `trading.stop_moved` /
  `trading.closed` / `trading.halted`, summary in Dutch.

- [ ] **Step 1: write the failing tests.**
  - `opening needs a valid service token` (401 without it).
  - `opening rejects an unknown pair` (only `BTC/EUR`, `ETH/EUR`), `rejects a missing stop`, `rejects a stop
    on the wrong side` (long: stop < entry; short: stop > entry), `rejects size <= 0`.
  - `opening charges the open fee to cash`.
  - `closing a long books gross minus both fees`: entry 100, exit 110, size 2, fees 0.5 and 0.55 → pnl
    18.95, cash +19.45.
  - `closing a short books the mirror`.
  - `closing a closed position returns 409`.
  - `halted account rejects entries with 422 until halted_until`.
  - `snapshot is cached`.
  - `every write records an agent event`.
- [ ] **Step 2: run** `--filter=TradingServiceTest`. Expected: FAIL.
- [ ] **Step 3: implement** with decimal strings and `bcmath` (`bcadd`/`bcsub`/`bcmul`, scale 8 for prices
  and sizes, 4 for fees, 2 for cash). Check that the bcmath extension is loaded in Herd PHP 8.4. If it isn't,
  use `brick/math` (already a Laravel dependency) instead.
- [ ] **Step 4: run.** Expected: PASS.

### Task 4: owner endpoints for company, departments, agents and trading (API)

**Files:**

- Create:
  - `app/Http/Controllers/Owner/{CompanyController,DepartmentController,AgentController,TradingController}.php`;
  - `app/Http/Requests/AgentUpdateRequest.php`;
  - `app/Http/Controllers/Service/AgentRegistryController.php`.
- Modify:
  - `routes/api.php`;
  - `app/Http/Controllers/Service/KnowledgeController.php` (`?audience=public` → `PUBLIC_CATEGORIES`).
- Test: `tests/Feature/CompanyApiTest.php`, `tests/Feature/TradingOwnerTest.php`.

**Interfaces:**

- Shapes exactly as in the JSON contract.
- Routes:
  - `GET company`, `GET departments/{key}`, `GET agents/{key}` (every role);
  - `PATCH agents/{key}` (`can:manage-agents`);
  - `GET trading` (every role);
  - `POST trading/reset` (`can:manage-agents`, `throttle:3,60`);
  - service `GET agents` returns `[{key, slug, enabled, status}]`.
- `pending_approvals`: pending actions whose `proposed_by` equals the slug of one of the department's agents.
- `GET trading`:
  - `pnl_today` = equity now − the first equity point since Amsterdam midnight (or starting equity);
  - `pnl_total` = equity − starting_equity;
  - closed positions: the last 50 since `reset_at`;
  - the equity curve covers 7 days since `reset_at`.
- Reset closes open positions at the snapshot mark (entry price when missing), with no fee and reason
  `reset`. It sets cash to 10000.00, `reset_at` to now and `halted_until` to null, and logs `trading.reset`.

- [ ] **Step 1: write the failing tests.**
  - `viewer reads company, department and agent`.
  - `company counts agents per status and pending approvals per department`: seed a pending action with
    proposed_by `commander` → customer has 1.
  - `agent detail includes workflow and last 20 events`.
  - `viewer and manager cannot patch an agent (403)`.
  - `director toggles enabled and edits workflow` (sets `workflow_edited_at` only when the workflow changes), `workflow over 5000 chars is rejected`, `switching off a locked agent returns 422`.
  - `unknown department or agent returns 404`.
  - `public knowledge excludes sop and contract`.
  - `service registry lists every agent with enabled`.
  - `trading shows account, open positions with unrealised pnl from snapshot marks, disclaimer`.
  - `trading falls back to entry price without snapshot`.
  - `reset closes everything and restores 10000.00`, `reset is forbidden for manager`.
- [ ] **Step 2: run.** Expected: FAIL.
- [ ] **Step 3: implement.**
- [ ] **Step 4: run** the whole API suite. Expected: all PASS.

### Task 5: market feed, network guard, indicators, fills (Python)

**Files:**

- Create `agents/src/blackdivision/departments/trading/`: `__init__.py`, `netguard.py`, `feed.py`,
  `indicators.py`, `fills.py`, `models.py`.
- Modify `core/config.py`, adding:
  - `trading_enabled: bool = False`;
  - `trading_fee_rate: float = 0.0025`;
  - `trading_rss_feeds: list[str] = ["https://www.coindesk.com/arc/outboundfeeds/rss/","https://cointelegraph.com/rss"]`;
  - `trading_pairs: list[str] = ["BTC/EUR","ETH/EUR"]`.
- Test: `agents/tests/trading/test_feed.py`, `test_indicators.py`, `test_fills.py`, plus fixtures under
  `agents/tests/trading/fixtures/` (Kraken OHLC and Ticker JSON samples, recorded shape, made-up numbers).

**Interfaces:**

- `netguard.BlockedHost(Exception)`.
- `netguard.GuardedClient(client: httpx.AsyncClient, extra_allowed: list[str])` with
  `async get_json(url, params=None) -> dict` and `async get_text(url) -> str`.
- `models.Candle(ts: int, open: float, high: float, low: float, close: float, volume: float)`.
- `models.Quote(bid: float, ask: float)` with property `spread_rate`.
- `models.Position(id: int, pair: str, side: str, agent: str, size: float, entry_price: float, stop_price: float, target_price: float|None, fees: float, opened_at: datetime)` with `risk_per_unit` and `r_multiple(mark) -> float`.
- `feed.PAIRS = {"BTC/EUR": "XBTEUR", "ETH/EUR": "ETHEUR"}`.
- `feed.KrakenFeed(guard)` with:
  - `async ohlc(pair, interval=1) -> list[Candle]` (drops Kraken's last, unfinished candle; raises
    `FeedError` when `error` is non-empty);
  - `async quote(pair) -> Quote`.
- `feed.resample(candles, minutes) -> list[Candle]`.
- `indicators.ema(values, period)`, `rsi(values, period=14)`, `atr(candles, period=14)`,
  `bollinger(values, period=20, k=2.0) -> list[tuple[float,float,float]]`, `slope(values, n=1) -> float`.
  All return lists aligned to the input, with `nan` before the warm-up.
- `fills.fill_price(side, action, quote) -> float`, `fills.fee(notional, rate) -> float`,
  `fills.stop_fill(position, candle) -> float | None`.

- [ ] **Step 1: write the failing tests.**
  - `test_guard_blocks_non_kraken_host` (`https://example.com` raises), `test_guard_allows_public_ohlc`,
    `test_guard_blocks_private_kraken_path` (`/0/private/AddOrder` raises), `test_guard_allows_configured_rss`.
  - `test_ohlc_parses_and_drops_unfinished_candle` (httpx MockTransport).
  - `test_feed_error_raises`.
  - `test_resample_1m_to_5m` (OHLC of 5 candles: first open, max high, min low, last close, summed volume).
  - `test_ema_matches_reference` (known 10-value series, period 3: hand-computed values within 1e-9).
  - `test_rsi_bounds`, `test_atr_reference`, `test_bollinger_middle_is_sma`.
  - `test_fill_long_open_at_ask_close_at_bid`, `test_fill_short_mirror`.
  - `test_stop_fill_touched_at_stop`, `test_stop_fill_gap_fills_at_open`, `test_stop_not_touched_returns_none`.
- [ ] **Step 2: run** `pytest -q tests/trading`. Expected: FAIL.
- [ ] **Step 3: implement.** Pure functions; no numpy (keep the dependencies as they are).
- [ ] **Step 4: run.** Expected: PASS.

### Task 6: the six agents' decision rules (Python, pure)

**Files:**

- Create `departments/trading/{risk.py,exit.py,entry.py,scalper.py,hedge.py,news.py,desk_state.py}`.
- Test: `agents/tests/trading/test_risk.py`, `test_exit.py`, `test_entry.py`, `test_scalper.py`,
  `test_hedge.py`, `test_news.py`.

**Interfaces:**

- `desk_state.DeskState(equity: float, cash: float, day_start_equity: float, positions: list[Position], news_loud: bool, halted: bool, enabled: dict[str,bool], marks: dict[str,float], last_candle_ts: dict[str,int])`.
- `desk_state.Proposal(agent: str, pair: str, side: str, size: float, stop: float, target: float|None, reason: str)`.
- `desk_state.Close(position_id: int, agent: str, reason: str, at_stop: float|None)`.
- `desk_state.StopMove(position_id: int, new_stop: float, reason: str)`.
- `risk.Risk(risk_per_trade=0.01, max_exposure=0.50, max_per_pair_agent=2, daily_loss=0.03)` with:
  - `stops(state, candles: dict[str,Candle]) -> list[Close]`;
  - `break_even(state) -> list[StopMove]`;
  - `daily_loss_used(state) -> float`;
  - `must_halt(state) -> bool`;
  - `allows(state, p: Proposal, quote: Quote) -> tuple[bool, str]`;
  - `exposure(state) -> float`;
  - `size_for(equity, entry, stop) -> float`.
- `exit.Exit().decide(state, candles5: dict[str,list[Candle]]) -> list[Close]`.
- `entry.Entry().propose(pair, candles5, equity, quote) -> Proposal | None`.
- `scalper.Scalper(fee_rate).propose(pair, candles1, candles5, equity, quote, open_scalps, scalps_last_hour, news_loud) -> Proposal | None`.
  Exposes `last_block_reason: str | None`; `"kosten te hoog voor scalpen"` when the cost gate blocks.
- `hedge.Hedge(correlation=0.8, trigger=0.30, target=0.15, release=0.10).decide(state, atr5: dict[str,float]) -> Proposal | Close | None`. Hedge proposals carry `is_hedge=True` and a stop at 2×ATR(14) on 5-minute candles.
- `Proposal` gets the field `is_hedge: bool = False`. `Risk.allows` checks hedges differently: they must lower the net exposure, and the gross notional after the hedge must stay at or below 1.00 of equity. The 1% sizing rule does not apply to hedges. Exit and break-even skip positions whose agent is `hedge`.
- `news.NewsWatch(guard, feeds, terms=TERMS)` with:
  - `async poll(now)`;
  - `is_loud(now, btc_candles) -> bool`;
  - `state(now, btc_candles) -> dict` (`{state, since, headlines[:5]}`).

- [ ] **Step 1: write the failing tests** (fixture candle series built in the tests):
  - Risk:
    - `test_size_risks_one_percent`: equity 10000, entry 100, stop 98 → size 50.
    - `test_rejects_when_exposure_would_exceed_half`.
    - `test_rejects_third_position_same_pair_agent`.
    - `test_rejects_entries_when_loud`.
    - `test_rejects_entries_when_halted`.
    - `test_must_halt_at_three_percent_daily_loss`.
    - `test_stop_close_uses_candle_low_for_long`.
    - `test_break_even_after_one_r`.
  - Exit: `test_exit_on_stall_after_half_r`, `test_no_exit_below_half_r`, `test_exit_at_two_r`.
  - Entry: `test_entry_long_on_cross_with_rsi_in_band`, `test_no_entry_when_rsi_above_70`,
    `test_entry_short_mirror`, `test_stop_is_one_and_half_atr`, `test_reason_text_mentions_ema_and_rsi`.
  - Scalper:
    - `test_scalper_blocked_by_costs_at_default_fee` (asserts `last_block_reason == "kosten te hoog voor scalpen"`);
    - `test_scalper_trades_when_fee_tiny` (fee 0.0001);
    - `test_scalper_limits_open_and_hourly`;
    - `test_scalper_idle_when_loud`.
  - Hedge:
    - `test_hedge_opens_on_other_pair_when_net_above_30_percent`;
    - `test_hedge_sizes_to_15_percent`;
    - `test_hedge_never_same_pair`;
    - `test_hedge_closes_below_10_percent`;
    - `test_hedge_has_two_atr_stop`;
    - `test_risk_allows_hedge_that_lowers_net_exposure_above_half_gross`;
    - `test_exit_and_break_even_skip_hedges`.
  - News:
    - `test_loud_on_term_within_hour`;
    - `test_quiet_after_hour`;
    - `test_loud_on_range_spike`;
    - `test_quiet_otherwise`;
    - `test_rss_parse_ignores_bad_items` (malformed XML → no crash, empty list).
- [ ] **Step 2: run.** Expected: FAIL.
- [ ] **Step 3: implement.** Parse RSS with `xml.etree.ElementTree`, wrapping parse errors. Strip HTML from
  titles.
- [ ] **Step 4: run.** Expected: PASS.

### Task 7: ledger client and the Desk engine (Python)

**Files:**

- Modify `core/laravel.py`, adding:
  - `_post_json` and `_patch`;
  - `agents_registry() -> dict[str,bool]`;
  - `trading_state() -> dict`;
  - `open_position(proposal, entry_price, fee) -> int`;
  - `move_stop(id, stop)`;
  - `close_position(id, exit_price, fee, reason)` (raises `PositionConflict` on 409);
  - `record_equity(equity)`;
  - `halt(until, reason)`;
  - `post_snapshot(marks, news, risk)`;
  - `knowledge(audience: str | None = "public")`.
- Modify `team.py`: the customer team's KnowledgeBase uses `audience="public"`.
- Create `departments/trading/engine.py`.
- Test: `agents/tests/trading/test_engine.py`, `agents/tests/test_laravel_client.py` (new cases).

**Interfaces:**

- `engine.Desk(laravel, feed, news, settings, clock=datetime.now)` with `async tick() -> TickResult(opened: int, closed: int, moved: int, skipped: list[str])`.
- The order: load the registry and state → fetch candles and quotes per pair (on `FeedError` mark the pair
  stale) → Risk stops and break-even → Exit → halt check → News state → Entry → Scalper → Hedge → equity point
  every 5 minutes → snapshot.
- Disabled agents (`enabled[key] is False`) are skipped for new proposals. Their open positions stay under
  Risk and Exit.
- One close per position per tick; Risk's reason wins.

- [ ] **Step 1: write the failing tests** with a fake Laravel client and a fake feed:
  - `test_tick_order_risk_before_entry`;
  - `test_position_closed_once_per_tick`;
  - `test_disabled_agent_positions_still_protected`;
  - `test_stale_feed_blocks_entries_not_stops`;
  - `test_feed_error_logged_once`;
  - `test_conflict_reloads_state`;
  - `test_halt_posted_when_daily_loss_hit`;
  - `test_equity_point_every_five_minutes`;
  - `test_snapshot_posted_each_tick`.

  Laravel client tests: `test_knowledge_requests_public_audience`, `test_close_position_409_raises_conflict`.
- [ ] **Step 2: run.** Expected: FAIL.
- [ ] **Step 3: implement.**
- [ ] **Step 4: run** `pytest -q`. Expected: the whole agents suite PASSES (63 existing + new).

### Task 8: engine loop, health and backtest (Python)

**Files:**

- Modify `app.py`: a lifespan that starts `asyncio` task `desk_loop()` when `settings.trading_enabled`. It
  ticks once at each minute boundary + 5 s, and on an exception logs and backs off up to 5 minutes. `/health`
  adds `"trading": "running" | "off"`.
- Create `departments/trading/backtest.py` (`run(candles1, fee_rate, spread=0.0005) -> BacktestResult(trades, fees, pnl, max_drawdown, assumptions: list[str])` and a `__main__` CLI that prints the assumptions first). It runs on 1-minute candles and resamples to 5 minutes inside. Fills use the close ± half the spread. News uses only the range-spike rule.
- Modify `agents/.env.example`: `TRADING_ENABLED=true`, `TRADING_FEE_RATE=0.0025`.
- Test: `agents/tests/trading/test_backtest.py`, `agents/tests/test_app.py` (new case).

- [ ] **Step 1: write the failing tests.**
  - `test_health_reports_trading_off_by_default`.
  - `test_backtest_is_deterministic_on_fixture`: the same input gives the same output twice.
  - `test_backtest_counts_fees`: total fees > 0 when trades > 0.
  - `test_backtest_drawdown_non_negative`.
- [ ] **Step 2: run.** Expected: FAIL.
- [ ] **Step 3: implement.**
- [ ] **Step 4: run** the agents suite. Expected: PASS.

### Task 9: portal pages Bedrijf, department, agent and Trading (web)

**Files:**

- Create `web/src/portal/company/{CompanyPage,DepartmentPage,AgentPage,TradingPage}.tsx` and their
  `*.test.tsx`.
- Modify:
  - `web/src/main.tsx` (routes `company`, `company/:key`, `agents/:key`, `trading`);
  - `web/src/portal/PortalLayout.tsx` (nav "Bedrijf", "Trading" for every role);
  - `web/src/portal/types.ts` (types for the JSON contract).
  - Create `web/src/portal/charts/LineChart.tsx` (an SVG equity curve, with its own test).
- Consumes: the JSON contract, `apiFetch`, the existing `Markdown.tsx` and the chart components in
  `portal/charts`.

- [ ] **Step 1: write the failing tests** (mock `apiFetch`):
  - `company map shows 8 tools, claude tile, 8 departments and knowledge counts`.
  - `department page lists agents with status labels in Dutch` (`draait`, `workflow klaar`, `wacht op tool`).
  - `switch hidden without manage-agents`.
  - `director toggles an agent (PATCH body {enabled:false})`.
  - `agent page renders workflow markdown and events`.
  - `trading page always shows the PAPIER banner and disclaimer`.
  - `trading shows open positions with agent and reason`.
  - `reset asks for confirmation before POST`.
  - `scalper cost note shown when present`: render the `kosten te hoog voor scalpen` text if an event of
    type `trading.scalper_blocked` is in the agent events.
- [ ] **Step 2: run** `npx vitest run src/portal/company`. Expected: FAIL.
- [ ] **Step 3: implement** in the current theme (tokens from `design-system/black-division/MASTER.md`). Money
  uses `Intl.NumberFormat('nl-NL', {style:'currency', currency:'EUR'})`. Refresh the trading page every 30 s
  while it is visible.
- [ ] **Step 4: run** vitest, tsc and `npm run build`. Expected: all PASS.

### Task 10: app screens Bedrijf, department, agent and Trading (mobile)

**Files:**

- Create:
  - `mobile/src/app/company/index.tsx`, `mobile/src/app/company/[key].tsx`, `mobile/src/app/agent/[key].tsx`, `mobile/src/app/trading.tsx`;
  - `mobile/src/screens/{CompanyScreen,DepartmentScreen,AgentScreen,TradingScreen}.tsx`;
  - `mobile/__tests__/company.test.tsx`, `mobile/__tests__/trading.test.tsx`.
- Modify:
  - `mobile/src/screens/InboxScreen.tsx` (links "Bedrijf", "Trading" in the nav row, which scrolls
    horizontally);
  - `mobile/src/screens/types.ts`;
  - `mobile/src/app/_layout.tsx` (`headerTitle` set once, no duplicate titles; see commit a79e0c3).

- [ ] **Step 1: write the failing tests:**
  - `company screen lists departments with counts`.
  - `department screen shows agents, switch only for director/owner`.
  - `agent screen shows workflow`.
  - `trading screen shows PAPIER banner, equity, open positions`.
  - `trading screen shows Risk meter percentages`.
- [ ] **Step 2: run** `npx jest --ci __tests__/company.test.tsx __tests__/trading.test.tsx`. Expected: FAIL.
- [ ] **Step 3: implement**, following the Forms screens and `ui.tsx` patterns.
- [ ] **Step 4: run** jest and tsc. Expected: PASS.

### Task 11: morning report sections per department (API)

**Files:**

- Modify `app/Services/Reports/ReportService.php`.
- Modify `app/Console/Commands/Prune.php`: record an `AgentEvent` with agent `archivist`, type `archive.pruned`, and the counts in the payload.
- The Commander LLM body stays first. Laravel appends the sections below it, also after the fallback body.
- Create `app/Services/Reports/Sections/{TradingSection,CompanySection,ArchiveSection}.php`
  with interface `ReportSection { public function lines(CarbonImmutable $from, CarbonImmutable $to): array; public function title(): string; }`.
- Test: `tests/Feature/ReportSectionsTest.php`.

- [ ] **Step 1: write the failing tests:**
  - `report has a Trading (papier) section with equity, pnl, trades per agent, fees, halts and the disclaimer
    line`.
  - `empty departments are omitted`.
  - `company section lists disabled agents and edited workflows`.
  - `existing customer lines unchanged` (the current ReportAndPruneTest still passes).
- [ ] **Step 2: run.** Expected: FAIL.
- [ ] **Step 3: implement.**
- [ ] **Step 4: run** the whole API suite. Expected: PASS.

### Task 12: smoke test, docs, env

**Files:**

- Modify:
  - `scripts/smoke.py` (steps 13 to 17, as in spec §7);
  - `docs/api-contract.md` (every new endpoint, with the JSON contract);
  - `README.md` (modules list);
  - `docs/otap.md` (trading checks in the A stage);
  - `api/.env.example` if config keys were added.

- [ ] **Step 1:** add the smoke steps.
- [ ] **Step 2: run** the smoke test against the running stack, as owner. Expected: 17/17 PASS.
- [ ] **Step 3:** update the docs.

## Final check (controller)

- Run all suites: API, agents, web (vitest, tsc, build), mobile (jest, tsc), plus smoke 17/17.
- A stage:
  - Portal: open Bedrijf → Trading → agent at 1440 and 390 px.
  - Emulator: Bedrijf and Trading screens.
  - Let the live engine run for 10 minutes with `TRADING_ENABLED=true`. Check that the snapshot, equity
    points and news state appear and that no host other than the allowlist was called (agents log).
- Fresh reviewer on the whole branch, then fixes test-first, then merge to main and push.
