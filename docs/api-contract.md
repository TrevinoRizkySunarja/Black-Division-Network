# API contract


Copy it into `docs/api-contract.md` in Task 1. JSON everywhere. Timestamps are ISO-8601 UTC.

**Laravel → agents** (header `X-Service-Token: <BD_SERVICE_TOKEN>`, base `BD_AGENTS_URL`, default `http://127.0.0.1:8100`)

| Method + path | Request | Response 200 |
|---|---|---|
| `GET /health` | – | `{"status":"ok","provider":"fake"\|"anthropic","trading":"running"\|"off"}` (no token needed) |
| `POST /v1/chat` | `{"conversation_id":int,"session_id":str,"message":str}` | `{"decision":"answer"\|"handoff","reply":str,"confidence":float,"flags":[str],"suggested_reply":str\|null}` |
| `POST /v1/contact` | `{"submission_id":int,"name":str,"email":str,"message":str}` | `{"suggested_reply":str,"flags":[str]}` |
| `POST /v1/report` | `{"date":"YYYY-MM-DD"}` | `{"markdown":str}` |
| `POST /v1/team-runs` | `{"run_id":uuid,"department","title","brief","workflows":{"tracker","predictor","commander","maker","reflector"}}` | 202; the team works in the background and reports on `/api/service/team-runs`. Too busy → 503 |

Wrong or missing token → 401 `{"detail":"invalid service token"}`.

**Agents → Laravel** (header `X-Service-Token`, base `LARAVEL_URL`, default `http://127.0.0.1:8000`)

| Method + path | Request | Response |
|---|---|---|
| `GET /api/service/knowledge?audience=public` | – | 200 `{"data":[{"id","title","body","category"}]}`, active general entries in `faq`, `pricing` and `policy` only. This is what the chatbot reads. Without `audience`: every active general entry, for internal agents. Any other or empty value → 422 |
| `GET /api/service/knowledge?department=ads` | – | the same shape: the active general entries in `faq`, `pricing` and `policy`, plus every active entry of that one department, for its own team runs. Entries of a department are never in another answer. Together with `audience`, empty or unknown → 422 |
| `GET /api/service/agents` | – | 200 `{"data":[{"key","slug","enabled":bool,"status"}]}` |
| `GET /api/service/events?since=ISO&type=str?` | – | 200 `{"data":[{"id","agent","type","summary","payload","created_at"}]}` |
| `GET /api/service/conversations/{id}` | – | 200 `{"data":{"id","status","messages":[{"role","text","created_at"}]}}` |
| `POST /api/service/events` | `{"agent","type","summary","payload"?}` | 201 |
| `POST /api/service/actions` | `{"type":"kb_suggestion","payload":{"title","body","question_key"},"proposed_by","reason"}` | 201 |

**Paper trading ledger, agents → Laravel** (header `X-Service-Token`). Fake money only; no endpoint reaches an exchange.

The agents send the fill price and the fee. Laravel does all sums with decimal arithmetic. Prices, sizes and money are
strings in responses; requests may send strings or numbers.

| Method + path | Request | Response |
|---|---|---|
| `GET /api/service/trading/state` | – | 200 `{"account":{"id","currency","starting_equity","cash","day_start_equity","halted":bool,"halted_until","reset_at"},"positions_open":[position]}` |
| `POST /api/service/trading/positions` | `{"agent","pair","side","size","entry_price","stop_price","target_price"?,"fee","reason"}` | 201 `{"id"}`; 422 when a field is invalid or the account is halted (then with `halted_until`) |
| `PATCH /api/service/trading/positions/{id}` | move the stop: `{"stop_price","agent"?,"reason"?}`, or close: `{"exit_price","fee","reason","agent"?}`, never both | 200 `{"data":position + {"status","exit_price","pnl","close_reason","closed_at"}}`; already closed → 409 |
| `POST /api/service/trading/equity` | `{"equity"}` | 201 `{"data":{"at","equity"}}` |
| `POST /api/service/trading/halt` | `{"until":ISO in the future,"reason","agent"?,"reset_at"?}` | 200 `{"data":{"halted_until","ignored":bool}}` |
| `POST /api/service/trading/snapshot` | `{"marks":{pair:price},"marks_at"?:ISO,"news"?:{"state":"quiet"\|"loud","since"?,"reason"?,"headlines"?:[{"title","url"?,"at"?}]},"risk"?:{"daily_loss_used","exposure"}}` | 200 `{"ok":true}`; kept for 10 minutes |

- `position` = `{"id","pair","side","agent","size","entry_price","stop_price","target_price","fees","open_reason","opened_at"}`.
- `pair` ∈ `BTC/EUR, ETH/EUR`; `side` ∈ `long, short`; `agent` is a slug such as `entry`. Sizes and prices are at least `0.00000001`.
- A stop is required. It sits below the entry for a long and above it for a short, and it may only move towards the
  price. A target sits on the other side.
- Open: `cash -= fee`. Close: `gross = (exit - entry) × size` for a long, `(entry - exit) × size` for a short;
  `cash += gross - fee`; `pnl = gross - both fees`. Fees round up; cash and P&L round down.
- A halt blocks new positions only. Stops and closes keep working.
- `reset_at` on a halt is `account.reset_at` from the state the tick started with (`null` when the account was never
  reset). If the account was reset since, the halt is ignored: `"ignored":true`, and nothing changes. Without the field
  the halt always counts.
- `marks_at` is the time of the oldest quote in `marks`. Without it, or when it lies in the future, the time of receipt
  counts.
- `day_start_equity` is the last equity point before midnight in Amsterdam, else the first point of today, else the
  starting equity. Points from before the last reset never count. On the day of a reset it is the starting equity.
- Ledger writes add an activity event: `trading.opened`, `trading.stop_moved`, `trading.closed` or `trading.halted`. The
  first three carry `position_id` in the payload, and `opened` and `stop_moved` also carry `stop_price`. Equity points and
  snapshots add none, except that a change of the news state adds `trading.news_loud` or `trading.news_quiet`.

**Strategy lab, agents → Laravel**: `PUT /api/service/trading/lab` with `{"made_at":ISO,"results":[Result]}` → 200
`{"data":{"results":int}}`. It replaces the whole previous set and adds a `trading.lab` event. See "Strategy lab" below.

**Team runs, agents → Laravel** (header `X-Service-Token`)

| Method + path | Request | Response |
|---|---|---|
| `PUT /api/service/team-runs/{uuid}` | `{"status":"running"\|"review"\|"failed","result"?,"error"?}`; `review` needs a `result` | 200 `{"data":{"uuid","status"}}` |
| `PUT /api/service/team-runs/{uuid}/steps/{position}` | `{"role","agent","status":"running"\|"done"\|"failed","output"?,"verdict"?}`; `done` needs an `output`, and from a reflector a `verdict` (`approved` or `revise`) | same |

- Positions 1 to 5 are tracker, predictor, commander, maker, reflector. Positions 6 (maker) and 7 (reflector) are the one
  revision; they only exist after step 5 said `revise`.
- Repeating a call gives 200 and changes nothing: the first text counts. A call that would go backwards gives 409: a
  run that already ended, a step that is done, a step before the one before it is done, or `review` before the steps
  are done. On 404 or 409 the agents stop working on the run.
- `output` and `result` hold at most 100,000 characters, `error` 2,000.
- Every call is a sign of life. A run that is silent for 15 minutes becomes `failed`
  (`blackdivision:expire-team-runs`, every minute from the scheduler). Starting a run needs a queue worker.

**Public** (browser widget; `key` = `BD_WIDGET_KEY`; throttle chat 20/min/IP, contact 5/min/IP)

| Method + path | Request | Response |
|---|---|---|
| `GET /api/widget/config?key=` | – | 200 `{"business_name","greeting","primary_color","language"}`; wrong key → 403 |
| `POST /api/chat` | `{"key","session_id","message"}` | 200 `{"conversation_id":int,"status":"answered"\|"handoff","reply":str,"show_handoff_form":bool}` |
| `POST /api/chat/{conversation}/contact` | `{"key","session_id","name","email","consent":true}` | 200 `{"ok":true}` |
| `GET /api/chat/{conversation}/messages?key=&session_id=&after_id=` | – | 200 `{"data":[{"id","role","text","created_at"}]}` (only roles `bot` and `owner`, id > after_id); session mismatch → 404 |
| `POST /api/contact` | `{"name","email","message","consent":true}` | 201 `{"ok":true}` |
| `GET /api/public/departments/{key}/page` | – (no key, no login, no cookie) | 200 `{"data":Text\|null}`, the published site text only; `null` = use the text that came with the site. Cacheable for 60 s, 120/min/IP, unknown → 404 |

**Owner** (Sanctum: web = SPA cookie session via `POST /login`, `POST /logout`; mobile = bearer token)

| Method + path | Notes |
|---|---|
| `POST /api/auth/token` | `{"email","password","device_name"}` → `{"token"}`; bad credentials → 422 |
| `GET /api/me` | `{"id","name","email","role","abilities","departments":{"ads":"lead"}}`; only departments with a level, always an object |
| `GET/POST /api/knowledge`, `PUT/DELETE /api/knowledge/{id}` | fields `title` (≤200), `body`, `category` ∈ `faq,sop,pricing,brand_voice,policy,contract`, `is_active`, `department` (key or `null` = general). The list holds general entries only; `?department=ads` gives those of ads only (view). Writing: general by role (`manage-knowledge`), with a department the edit level there, moving needs both sides. Leaving `department` out of a PUT keeps it where it is |
| `GET /api/conversations`, `GET /api/conversations/{id}` | list is paginated, newest first; show includes messages |
| `GET /api/contact-submissions` | paginated |
| `GET /api/actions?status=pending` | paginated; each has `id,type,payload,proposed_by,reason,status,created_at` |
| `POST /api/actions/{id}/approve` | `{"text"?:str≤5000}` → 200 action; not pending → 409 |
| `POST /api/actions/{id}/reject` | `{"reason":str required}` → 200; not pending → 409 |
| `GET /api/events` | paginated, newest first; each has `department` (key or `null`). Events of a department without a level are left out |
| `GET /api/reports`, `GET /api/reports/{date}`, `POST /api/reports/generate` | generate = today's date in `Europe/Amsterdam`. Parts about a department without a level are left out of `body`, with a line that says so |
| `GET /api/company` | the company map, see below |
| `GET /api/departments/{key}` | view: one department with its agents (no workflow text); unknown → 404. The rest of a section: see "Departments" |
| `GET /api/agents/{key}` | view: one agent with its workflow and last 20 events; `key` includes the department, e.g. `trading.entry` |
| `PATCH /api/agents/{key}` | director and owner (`manage-agents`, and access to the department): `{"enabled"?:bool,"workflow"?:str≤5000}`, at least one → 200 `{"agent"}`. Switching off a locked agent → 422 |
| `GET /api/team-runs?department=&status=&page=` | assignments, newest first, 20 per page, without `steps` and `result`. Both filters are optional. Only departments with a level; asking for another one → 403 |
| `GET /api/team-runs/{uuid}` | view: `{"data":Run}`, see below |
| `POST /api/team-runs` | the edit level at that department, whatever the role, 10 per hour per person: `{"department","title"≤160,"brief"≤4000}` → 201 `{"data":Run}`. 422 on `department` when it is unknown, is `trading`, or has one of its five switched off |
| `POST /api/team-runs/{uuid}/approve`, `POST /api/team-runs/{uuid}/reject` | the lead level at the run's department, whatever the role; reject needs `{"reason"≤1000}` → 200 `{"data":Run}`; 409 unless the status is `review`. Approving marks the draft approved and sends nothing |
| `GET /api/trading/lab`, `GET /api/trading/lab/{id}` | view on trading: the strategy lab, see below |
| `GET /api/trading` | view on trading: the paper trading desk, see below |
| `POST /api/trading/reset` | director and owner, 3 per hour → 200, same shape as `GET /api/trading`. Closes open positions at the last price without a fee and sets the account to 10,000. Nothing is deleted: totals, trade log and curve count from the reset |

Every role can read these, except what is inside a department: that needs a level there (see "Departments"). Without the
ability or the level: 403 on a single item, and lists leave it out.

```jsonc
// GET /api/company
{
  "tools": [{"key": "inbox", "name": "Inbox", "status": "internal", "note": "Chat en formulieren van de website"}],
  "claude": {"agents_total": 52, "agents_enabled": 52, "agents_running": 15},   // departments with a level only
  "departments": [{"key": "chatbots", "name": "AI-chatbots", "mission": "...", "accent": "#A6CF6A", "for_sale": true,
                   "total": 5, "enabled": 5, "status": {"running": 3, "ready": 2, "needs_tool": 0}, "pending_approvals": 0,
                   "access": "view"},   // view, edit, lead
                  {"key": "books", "name": "Boekverkoop", "accent": "#...", "for_sale": true, "access": null}],   // locked: only this
  "knowledge": {"faq": 12, "sop": 0, "pricing": 2, "brand_voice": 1, "policy": 1, "contract": 0}  // active general entries
}

// GET /api/departments/{key}
{
  "department": {"key": "trading", "name": "Trading (papier)", "mission": "..."},
  "agents": [{"key": "trading.risk", "slug": "risk", "role": "specialist", "name": "Risk", "job": "...", "trigger": "...", "tools": [],
              "needs_approval": false, "status": "running", "enabled": true,
              "locked": true, "locked_reason": "veiligheid", "last_run_at": null}],
  "access": "edit",
  "handbook": {"body": "# ...", "updated_at": "...", "updated_by": "Mila"},   // null when empty; updated_by null = came with the app
  "counts": {"board": 4, "files": 1, "knowledge": 2, "runs_review": 1},         // files are board items too
  "page": {"published_at": "...", "has_draft": true}                            // null: no text of its own
}

// GET /api/agents/{key}: the list fields plus department, workflow and workflow_edited_at
{
  "agent": {"...": "...", "department": "trading", "workflow": "## Doel\n...", "workflow_edited_at": null},
  "events": [{"id": 1, "type": "trading.opened", "summary": "...", "created_at": "..."}]
}

// GET /api/trading: money has 2 decimals, prices and sizes have 8, all as strings
{
  "account": {"currency": "EUR", "starting_equity": "10000.00", "cash": "...", "equity": "...",
              "pnl_today": "...", "pnl_total": "...", "halted_until": null},
  "positions_open": [{"id": 1, "pair": "BTC/EUR", "side": "long", "agent": "entry", "size": "...",
                      "entry_price": "...", "stop_price": "...", "target_price": null, "mark_price": "...",
                      "unrealised_pnl": "...", "fees": "...", "open_reason": "...", "opened_at": "..."}],
  "positions_closed": [{"...": "...", "exit_price": "...", "pnl": "...", "close_reason": "...", "closed_at": "..."}],
  "equity_curve": [{"at": "...", "equity": "..."}],
  "marks_at": "...", "marks_stale": false,
  "news": {"state": "quiet", "since": "...", "headlines": [{"title": "...", "url": "...", "at": "..."}]},
  "risk": {"daily_loss_used": 0.012, "daily_loss_limit": 0.03, "exposure": 0.21, "exposure_cap": 0.5},
  "agents": [{"key": "trading.entry", "name": "Entry", "enabled": true, "locked": false}],
  "disclaimer": "Papier, geen echt geld, geen advies"
}
```

- Tool `status` ∈ `connected, internal, not_connected`; agent `status` ∈ `running, ready, needs_tool`.
- The nine departments, in site order: `chatbots, software, growth, admin, ads, faceless, data, books, trading`. Only
  `trading` is not `for_sale`.
- Agent `role` ∈ `tracker, predictor, commander, maker, reflector, specialist`, listed in that order. The slug is
  `<department>_<role>`, except `tracker`, `predictor` and `commander` of `chatbots`, which also run the live chat.
- Departments and agents that left the register are archived: they are in no list, count or report, and give 404.
- `pending_approvals` counts pending actions whose `proposed_by` is the slug of one of the department's agents.
- `positions_closed` holds the last 50 and `equity_curve` the last 7 days, both since the last reset.
- Without a snapshot from the last 10 minutes, `mark_price` is the entry price and `news` and `risk` are `null`.
- `unrealised_pnl` is before the fee to close.
- `marks_at` is the time of the last known prices, also after the snapshot expired; `null` when there never were any.
- `marks_stale` is `true` when a position is open and its price is missing or 10 minutes old or older. `equity`,
  `pnl_today`, `pnl_total` and `unrealised_pnl` can then hide a loss, so a screen must show a warning with them. The
  morning report uses the last stored equity point instead and says since when there is no current price.

## Departments

A **role** is about the company, a **level** about one department. No level: name and colour only. Each level includes
the ones before it. Owner and director always lead everywhere, also without a row. A new person has nothing. One place
decides: `App\Services\Departments\Access`, behind the gates `view-department`, `edit-department`, `lead-department`.

| Level | Can |
|---|---|
| `view` | read everything inside |
| `edit` | view + board, files, knowledge of the department, draft site text, start an assignment |
| `lead` | edit + approve or reject an assignment, publish or revert site text, write the handbook |

| Method + path | Level | Notes |
|---|---|---|
| `PUT /api/departments/{key}/handbook` | lead | `{"body"≤20000,"updated_at"?}` → `{"handbook":{"body","updated_at","updated_by"}}` |
| `GET /api/departments/{key}/items` | view | `{"data":[Item]}`, by column and position |
| `GET /api/departments/{key}/items?deleted=1` | edit | `{"data":[Item + "deleted_at"]}`: what can still be put back, newest first, at most 100. The files themselves are not served until the item is back |
| `POST /api/departments/{key}/items` | edit | `{"kind","title"≤160,"body"?≤5000,"url"?≤2048,"status"?}`, or multipart with `file` → 201 `{"data":Item}`. `url` only and always on a link, http or https. Goes to the bottom of its column. At most 500 items per board (422 on `title`) |
| `PATCH /api/departments/{key}/items/{id}` | edit | `{"title"?,"body"?,"url"?,"status"?,"position"?}` → `{"data":Item}`. `position` is the place in the column, from 0; the others shift, so read the list again after a move |
| `DELETE /api/departments/{key}/items/{id}` | edit | 204. Kept for 30 days, then really gone, with its file |
| `POST /api/departments/{key}/items/{id}/restore` | edit | `{"data":Item}`; the board already has 500 items → 422 on `item` |
| `GET /api/departments/{key}/items/{id}/file` | view | the file, always as a download |
| `GET /api/departments/{key}/page` | view | `{"draft":Text\|null,"published":Text\|null,"published_at","published_by","version"}` |
| `PUT /api/departments/{key}/page` | edit | `{"text":Text,"version"?}` → same shape |
| `POST /api/departments/{key}/page/publish` | lead | `{"version"?}` → same shape, the draft is empty again. Without a draft → 422 on `text` |
| `POST /api/departments/{key}/page/revert` | lead | `{"version"?}` → same shape, draft and published both `null`: back to the text that came with the site |
| `GET /api/departments/{key}/access` | owner, director | `{"data":[{"user_id","name","email","role","level","fixed"}]}`; `fixed` = owner or director, always lead |
| `PUT /api/departments/{key}/access/{user}` | owner, director | `{"level":"view"\|"edit"\|"lead"\|null}` → `{"data":row}`. For an owner or director → 422 |

`POST /api/users` also takes `"departments": {"ads":"edit"}`; it is ignored for an owner or director.

```jsonc
// Item
{"id": 1, "kind": "note", "title": "...", "body": null, "url": null,      // kind: note, link, file; never changes
 "file": null,                                                            // or {"name", "size" (bytes), "mime"}
 "status": "idea", "position": 0, "created_by": "Mila", "updated_at": "..."}   // status: idea, busy, done

// Text: plain text without HTML and line breaks. Every part is needed, anything else is refused
{"line": "≤160", "facts": ["3, each ≤120"], "intro": "≤800", "get": ["3 to 8, each ≤200"],
 "steps": [{"title": "≤120", "text": "≤1000"}],   // exactly 3
 "need": ["1 to 8, each ≤200"]}
```

- **Two people at once**: send back the `version` (site text) or `updated_at` (handbook, exactly as received) you started
  from. Somebody saved in between → 409 `{"message"}` and nothing is stored. Without it the last one wins.
- **Files**: at most 8 MB; pdf, png, jpg, webp, txt, md, csv, xlsx, docx. The content has to match the name; Office files
  with macros are refused. PHP has to allow it too: `upload_max_filesize` 9M, `post_max_size` 10M.
  All files of a department together, deleted ones included, have 500 MB (`BD_BOARD_MAX_MB`); above that → 422 on `file`.
  Text is UTF-8, or UTF-16 with a byte order mark.
- **Text**: control characters and text over the limit are refused (422), never cleaned up quietly. Show it as text.
- `created_by`, `updated_by` and `published_by` are names, `null` when that account is gone.
- Writes: 60 per minute per person.
- Trading has a site text too. Its status and disclaimer are not in `Text`, so nobody can change them here.
- Every change is an event, with who, what and which department, without the text: `board.added`, `board.updated`,
  `board.moved`, `board.removed`, `board.restored`, `page.saved`, `page.published`, `page.reverted`, `handbook.updated`,
  `knowledge.added`, `knowledge.updated`, `knowledge.moved`, `knowledge.removed`, `access.changed`.
- A handbook starts as `api/resources/handbooks/<key>.md`. `blackdivision:sync-company` fills it in only when it is empty.

## Team runs

A team reads the general knowledge and that of its own department.

```jsonc
// Run
{
  "uuid": "...", "department": "ads", "title": "...", "brief": "...",
  "status": "review",             // queued, running, review, approved, rejected, failed
  "result": "# Concept\n...",     // markdown, null until review
  "error": null,                  // why it failed, in Dutch
  "decision_note": null,          // the reason of a rejection
  "created_at": "...", "finished_at": "...", "decided_at": null,   // finished = the team is done (review or failed)
  "steps": [{"position": 1, "role": "tracker", "agent": "ads_tracker", "status": "done", "output": "...",
             "verdict": null, "started_at": "...", "finished_at": "..."}]   // status: waiting, running, done, failed
}
```

- Five steps from the start, six or seven after a revision. A draft whose second check still has points also goes to
  `review`: the owner decides.
- Runs show in the activity feed as `team.started`, `team.step`, `team.review`, `team.failed`, `team.approved` and
  `team.rejected`, with `run` (the uuid) and `department` in the payload, and in the morning report under "Opdrachten".

## Strategy lab

Paper only. It says what a rule did on old prices and how strong the evidence is, never that it will make a profit.

```jsonc
// GET /api/trading/lab: made_at is null while there is no set yet
{"made_at": "...", "disclaimer": "Papier, geen echt geld, geen advies", "results": [Result without candles, trades_list, equity]}
// GET /api/trading/lab/{id}: the whole Result plus made_at and disclaimer, not wrapped in "data"
// Result
{
  "id": "ema_trend:BTC-EUR:1d:long",   // always strategy:pair:timeframe:side
  "strategy": "ema_trend", "name": "EMA-trend", "rule": "...", "pair": "BTC/EUR", "timeframe": "1d", "side": "long",
  "from": "2025-01-01", "to": "2026-12-20", "params": {"fast": 20, "slow": 50}, "combinations": 24,
  "net_return": 0.031, "benchmark_return": 0.12, "max_drawdown": 0.08, "benchmark_drawdown": 0.3, "trades": 41,
  "win_rate": 0.39, "profit_factor": 1.1, "sharpe": 0.4, "mean_trade": 0.0011, "interval": [-0.004, 0.006],
  "verdict": "none", "why": "...",
  "candles": [[1766016000, 100, 110, 95, 105.5]],
  "trades_list": [{"side": "long", "in_ts": 1766016000, "in_price": 100, "out_ts": 1766102400, "out_price": 102, "net": 0.0149}],
  "equity": [[1766016000, 1, 1]]
}
```

- The whole set is refused with 422, and the old one stays, when anything is off: a missing or unknown field, a number
  sent as text, times out of order or in milliseconds (they are whole seconds), a high below the close.
- Sizes: 1 to 100 results; per result at most 300 candles, 300 trades and 400 equity points. Equity starts at 1 for both
  lines. The body may be 8 MB, whatever `post_max_size` says; a web server in front needs the same limit.
- `win_rate`, `profit_factor`, `sharpe`, `mean_trade` and `interval` may be `null`.
- A verdict of `weak` or `strong_so_far` needs at least 30 trades and an interval that does not go below zero.

## Proposals (module 4)

Amounts are whole cents. Reading is open to every role, except clients; those and all writing need `send-documents` (director, owner).

| Endpoint | What it does |
| --- | --- |
| `GET /api/prices`, `PUT /api/prices/{key}` | The price book: `{name, unit: once\|month, cents, vat_bp: 0\|900\|2100, is_active?}` |
| `GET /api/clients`, `POST /api/clients`, `PUT /api/clients/{id}` | `{company, contact_name, email, address?, postcode?, city?, kvk?, notes?}` |
| `POST /api/clients/{id}/proposals` | Draft: `{items: [{key, quantity?, cents?, reason?}], intro?, valid_days}`. An amount that differs from the price book needs a `reason`. |
| `GET /api/documents`, `GET /api/documents/{uuid}` | List, and one with content and log |
| `POST /api/documents/{uuid}/send` | Freezes the content and returns `{data: {token, url}}` once. Nothing is mailed. The link is `{site}/d#{token}`. 409 when it was already sent. |
| `POST /api/documents/{uuid}/link` | A new link for the same content; the old one stops working. Same answer as `send`. 409 for drafts and withdrawn proposals. |
| `POST /api/documents/{uuid}/versions` | A change: a new draft version. 409 after an agreement. |
| `POST /api/documents/{uuid}/withdraw` | Every link stops working. 409 after an agreement. |
| `PUT /api/documents/{uuid}/kickoff` | `{at, minutes}`, only after an agreement. The client sees it as `kickoff` on their page. |
| `GET /api/public/document` | For the client, token in the `X-Document-Token` header: `{status, content, sha256, agreed}`. Every bad link gives the same 404. |
| `GET /api/documents/{uuid}/pdf`, `GET /api/public/document/pdf` | The PDF stored when the proposal was fixed, byte for byte. 404 for drafts, bad links and replaced versions. |
| `POST /api/public/document/agree` | `{name, company, sha256, confirm}`. Repeating it returns the first agreement. 409 other content, 410 expired or replaced. |
