# API contract


Copy it into `docs/api-contract.md` in Task 1. JSON everywhere. Timestamps are ISO-8601 UTC.

**Laravel → agents** (header `X-Service-Token: <BD_SERVICE_TOKEN>`, base `BD_AGENTS_URL`, default `http://127.0.0.1:8100`)

| Method + path | Request | Response 200 |
|---|---|---|
| `GET /health` | – | `{"status":"ok","provider":"fake"\|"anthropic","trading":"running"\|"off"}` (no token needed) |
| `POST /v1/chat` | `{"conversation_id":int,"session_id":str,"message":str}` | `{"decision":"answer"\|"handoff","reply":str,"confidence":float,"flags":[str],"suggested_reply":str\|null}` |
| `POST /v1/contact` | `{"submission_id":int,"name":str,"email":str,"message":str}` | `{"suggested_reply":str,"flags":[str]}` |
| `POST /v1/report` | `{"date":"YYYY-MM-DD"}` | `{"markdown":str}` |

Wrong or missing token → 401 `{"detail":"invalid service token"}`.

**Agents → Laravel** (header `X-Service-Token`, base `LARAVEL_URL`, default `http://127.0.0.1:8000`)

| Method + path | Request | Response |
|---|---|---|
| `GET /api/service/knowledge?audience=public` | – | 200 `{"data":[{"id","title","body","category"}]}`, active entries in `faq`, `pricing` and `policy` only. This is what the chatbot reads. Without `audience`: every active entry, for internal agents. Any other or empty value → 422 |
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

**Public** (browser widget; `key` = `BD_WIDGET_KEY`; throttle chat 20/min/IP, contact 5/min/IP)

| Method + path | Request | Response |
|---|---|---|
| `GET /api/widget/config?key=` | – | 200 `{"business_name","greeting","primary_color","language"}`; wrong key → 403 |
| `POST /api/chat` | `{"key","session_id","message"}` | 200 `{"conversation_id":int,"status":"answered"\|"handoff","reply":str,"show_handoff_form":bool}` |
| `POST /api/chat/{conversation}/contact` | `{"key","session_id","name","email","consent":true}` | 200 `{"ok":true}` |
| `GET /api/chat/{conversation}/messages?key=&session_id=&after_id=` | – | 200 `{"data":[{"id","role","text","created_at"}]}` (only roles `bot` and `owner`, id > after_id); session mismatch → 404 |
| `POST /api/contact` | `{"name","email","message","consent":true}` | 201 `{"ok":true}` |

**Owner** (Sanctum: web = SPA cookie session via `POST /login`, `POST /logout`; mobile = bearer token)

| Method + path | Notes |
|---|---|
| `POST /api/auth/token` | `{"email","password","device_name"}` → `{"token"}`; bad credentials → 422 |
| `GET /api/me` | `{"id","name","email"}` |
| `GET/POST /api/knowledge`, `PUT/DELETE /api/knowledge/{id}` | fields `title` (≤200), `body`, `category` ∈ `faq,sop,pricing,brand_voice,policy,contract`, `is_active` |
| `GET /api/conversations`, `GET /api/conversations/{id}` | list is paginated, newest first; show includes messages |
| `GET /api/contact-submissions` | paginated |
| `GET /api/actions?status=pending` | paginated; each has `id,type,payload,proposed_by,reason,status,created_at` |
| `POST /api/actions/{id}/approve` | `{"text"?:str≤5000}` → 200 action; not pending → 409 |
| `POST /api/actions/{id}/reject` | `{"reason":str required}` → 200; not pending → 409 |
| `GET /api/events` | paginated, newest first |
| `GET /api/reports`, `GET /api/reports/{date}`, `POST /api/reports/generate` | generate = today's date in `Europe/Amsterdam` |
| `GET /api/company` | the company map, see below |
| `GET /api/departments/{key}` | one department with its agents (no workflow text); unknown → 404 |
| `GET /api/agents/{key}` | one agent with its workflow and last 20 events; `key` includes the department, e.g. `trading.entry` |
| `PATCH /api/agents/{key}` | director and owner (`manage-agents`): `{"enabled"?:bool,"workflow"?:str≤5000}`, at least one → 200 `{"agent"}`. Switching off a locked agent → 422 |
| `GET /api/trading` | the paper trading desk, see below |
| `POST /api/trading/reset` | director and owner, 3 per hour → 200, same shape as `GET /api/trading`. Closes open positions at the last price without a fee and sets the account to 10,000. Nothing is deleted: totals, trade log and curve count from the reset |

Every role can read these. A role without the ability gets 403 on the writes.

```jsonc
// GET /api/company
{
  "tools": [{"key": "inbox", "name": "Inbox", "status": "internal", "note": "Chat en formulieren van de website"}],
  "claude": {"agents_total": 41, "agents_enabled": 41, "agents_running": 10},
  "departments": [{"key": "sales", "name": "Sales", "mission": "...", "total": 5, "enabled": 5,
                   "status": {"running": 0, "ready": 4, "needs_tool": 1}, "pending_approvals": 0}],
  "knowledge": {"faq": 12, "sop": 0, "pricing": 2, "brand_voice": 1, "policy": 1, "contract": 0}  // active entries
}

// GET /api/departments/{key}
{
  "department": {"key": "trading", "name": "Trading (papier)", "mission": "..."},
  "agents": [{"key": "trading.risk", "slug": "risk", "name": "Risk", "job": "...", "trigger": "...", "tools": [],
              "needs_approval": false, "status": "running", "enabled": true,
              "locked": true, "locked_reason": "veiligheid", "last_run_at": null}]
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
- `pending_approvals` counts pending actions whose `proposed_by` is the slug of one of the department's agents.
- `positions_closed` holds the last 50 and `equity_curve` the last 7 days, both since the last reset.
- Without a snapshot from the last 10 minutes, `mark_price` is the entry price and `news` and `risk` are `null`.
- `unrealised_pnl` is before the fee to close.
- `marks_at` is the time of the last known prices, also after the snapshot expired; `null` when there never were any.
- `marks_stale` is `true` when a position is open and its price is missing or 10 minutes old or older. `equity`,
  `pnl_today`, `pnl_total` and `unrealised_pnl` can then hide a loss, so a screen must show a warning with them. The
  morning report uses the last stored equity point instead and says since when there is no current price.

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
