# Black Division MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local, fully tested monorepo in which three Python agents run a customer-service chatbot for one demo business. Owners approve handoffs, email replies and FAQ suggestions in a React portal and an Expo app, and get a 07:00 report.

**Architecture:** Laravel (`api/`) owns the database, auth and every customer- or owner-facing endpoint. A FastAPI service (`agents/`) holds Tracker, Predictor and Commander on an in-process message bus with one shared tool registry. Laravel calls the agents over HTTP, and the agents read history from and post events back to Laravel with a shared service token. `web/` (React) and `mobile/` (Expo) are two clients on the same Laravel API.

**Tech Stack:** PHP 8.4, Laravel 12, Sanctum, Pest · Python 3.12, FastAPI, httpx, pydantic-settings, rank-bm25, anthropic SDK, pytest, pytest-asyncio, respx · React 19 + Vite + TypeScript, react-router, Tailwind, Vitest + Testing Library · Expo (latest SDK, TypeScript, expo-router), expo-secure-store, jest-expo + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-12-15-black-division-mvp-design.md`

## Global Constraints

- Repo root: `C:\Users\serve\Development\BD-Business`, remote `https://github.com/TrevinoRizkySunarja/Black-Division-Network` (**public**).
- No secrets, real customer data or real client names in code, seeds, tests or history. Only `.env.example` files with placeholders are committed; `.env` is gitignored everywhere.
- The brand name "Black Division" lives in one config value per app (`BD_BUSINESS_NAME` / `BRAND_NAME`), never hard-coded in more than one place per app.
- All tests run offline, with no paid API calls. The agents' default `LLM_PROVIDER=fake`.
- Laravel mail driver defaults to `log`.
- The visitor-facing language defaults to Dutch (`nl`), with `en` supported. Code, comments and docs are in English.
- Limits (all configurable in `.env`): confidence threshold `0.7`; max `30` visitor messages per chat session; max `500` LLM calls per day; chat timeout from Laravel to the agents `20` s; retention `90` days; report at `07:00` `Europe/Amsterdam`; widget polls every `10` s, only while a handoff is pending.
- Emails to customers are **only** sent when the owner approves an action.
- Python is not installed yet. Trevino runs `winget install Python.Python.3.12` before Phase B. Phase A does not need Python.
- Commit after every task with a Conventional Commit message ending in `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Push only in Task 20.

## Review Focus

1. **Empty, whitespace-only or very long chat messages:** the API returns 422 (max 1000 chars, trimmed, min 1) and the widget disables Send. → Task 6 `test_chat_rejects_empty_and_too_long`, Task 15 `disables send for blank input`.
2. **The agents service is down or times out:** the visitor still gets the handoff text plus the form, never a 500, and an action is created. → Task 6 `test_chat_falls_back_to_handoff_when_agents_unreachable`.
3. **Dutch number formats in grounding:** `€ 45,-`, `45,00`, `12,50` and `45 euro` count as the same fact as `45` / `12.5`. → Task 11 `test_dutch_number_formats_match`.
4. **Double approve** (two taps on the phone, portal and app at the same time): the second approve returns 409 and the mail goes out once. → Task 8 `test_second_approve_returns_409_and_sends_once`.
5. **Polling with someone else's conversation id or a wrong session id:** 404, no leak of other visitors' chats. → Task 6 `test_polling_with_wrong_session_returns_404`.

---

## Shared HTTP contract (every task follows this exactly)

Copy it into `docs/api-contract.md` in Task 1. JSON everywhere. Timestamps are ISO-8601 UTC.

**Laravel → agents** (header `X-Service-Token: <BD_SERVICE_TOKEN>`, base `BD_AGENTS_URL`, default `http://127.0.0.1:8100`)

| Method + path | Request | Response 200 |
|---|---|---|
| `GET /health` | – | `{"status":"ok","provider":"fake"\|"anthropic"}` (no token needed) |
| `POST /v1/chat` | `{"conversation_id":int,"session_id":str,"message":str}` | `{"decision":"answer"\|"handoff","reply":str,"confidence":float,"flags":[str],"suggested_reply":str\|null}` |
| `POST /v1/contact` | `{"submission_id":int,"name":str,"email":str,"message":str}` | `{"suggested_reply":str,"flags":[str]}` |
| `POST /v1/report` | `{"date":"YYYY-MM-DD"}` | `{"markdown":str}` |

Wrong or missing token → 401 `{"detail":"invalid service token"}`.

**Agents → Laravel** (header `X-Service-Token`, base `LARAVEL_URL`, default `http://127.0.0.1:8000`)

| Method + path | Request | Response |
|---|---|---|
| `GET /api/service/knowledge` | – | 200 `{"data":[{"id","title","body","category"}]}` (active entries only) |
| `GET /api/service/events?since=ISO&type=str?` | – | 200 `{"data":[{"id","agent","type","summary","payload","created_at"}]}` |
| `GET /api/service/conversations/{id}` | – | 200 `{"data":{"id","status","messages":[{"role","text","created_at"}]}}` |
| `POST /api/service/events` | `{"agent","type","summary","payload"?}` | 201 |
| `POST /api/service/actions` | `{"type":"kb_suggestion","payload":{"title","body","question_key"},"proposed_by","reason"}` | 201 |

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
| `GET/POST /api/knowledge`, `PUT/DELETE /api/knowledge/{id}` | fields `title` (≤200), `body`, `category` ∈ `faq,sop,pricing,brand_voice,policy`, `is_active` |
| `GET /api/conversations`, `GET /api/conversations/{id}` | list is paginated, newest first; show includes messages |
| `GET /api/contact-submissions` | paginated |
| `GET /api/actions?status=pending` | paginated; each has `id,type,payload,proposed_by,reason,status,created_at` |
| `POST /api/actions/{id}/approve` | `{"text"?:str≤5000}` → 200 action; not pending → 409 |
| `POST /api/actions/{id}/reject` | `{"reason":str required}` → 200; not pending → 409 |
| `GET /api/events` | paginated, newest first |
| `GET /api/reports`, `GET /api/reports/{date}`, `POST /api/reports/generate` | generate = today's date in `Europe/Amsterdam` |

---

## Task 1: Repo skeleton

**Files:**
- Create: `.gitignore`, `.editorconfig`, `README.md` (stub: name + "work in progress"), `docs/api-contract.md` (the contract above)

**Interfaces:** Produces: folder layout `agents/ api/ web/ mobile/ docs/`.

- [ ] **Step 1:** Write `.gitignore` covering `.env`, `vendor/`, `node_modules/`, `.venv/`, `__pycache__/`, `*.sqlite`, `dist/`, `dist-widget/`, `.expo/`, `storage/*.key`, `.idea/`, `.vscode/`. Write `.editorconfig` (utf-8, lf, 4 spaces for php/py, 2 for ts/tsx/json/yml).
- [ ] **Step 2:** Verify: `git check-ignore -v api/.env agents/.venv web/node_modules` prints a rule for each.
- [ ] **Step 3: Commit** `chore: repo skeleton and API contract`

---

# Phase A — `api/` (Laravel)

## Task 2: Laravel scaffold, config, schema, seed

**Files:**
- Create via `composer create-project laravel/laravel api`, then `php artisan install:api` (Sanctum) and Pest (`composer require pestphp/pest pestphp/pest-plugin-laravel --dev --with-all-dependencies`, `./vendor/bin/pest --init`)
- Create: `api/config/blackdivision.php`, migrations for `knowledge_entries, conversations, chat_messages, contact_submissions, actions, agent_events, reports`, models `KnowledgeEntry, Conversation, ChatMessage, ContactSubmission, Action, AgentEvent, Report`, `api/database/seeders/DemoSeeder.php`
- Modify: `api/.env.example`, `api/config/cors.php`, `api/bootstrap/app.php` (`statefulApi()`), `api/database/seeders/DatabaseSeeder.php`
- Test: `api/tests/Feature/SchemaTest.php`

**Interfaces:**
- Produces: `config('blackdivision.*')` keys: `business_name` (env `BD_BUSINESS_NAME`, default `Fietsfix Noord`), `greeting`, `primary_color` (`#111111`), `language` (`nl`), `widget_key` (`BD_WIDGET_KEY`), `allowed_origins` (csv `BD_ALLOWED_ORIGINS`, default `http://localhost:5173`), `agents_url` (`http://127.0.0.1:8100`), `service_token` (`BD_SERVICE_TOKEN`), `agents_timeout` (20), `max_messages_per_session` (30), `retention_days` (90), `report_time` (`07:00`), `timezone` (`Europe/Amsterdam`).
- Columns:
  - `knowledge_entries(title string200, body text, category string, is_active bool=true)`
  - `conversations(session_id string64 index, status string='open' [open|handoff|closed], visitor_name null, visitor_email null, consent_at null, message_count uint=0)`
  - `chat_messages(conversation_id fk cascade, role string [visitor|bot|owner], text text)`
  - `contact_submissions(name string120, email string190, message text, consent_at timestamp, status string='new' [new|answered])`
  - `actions(type string [chat_handoff|email_reply|kb_suggestion], payload json, proposed_by string, reason string null, status string='pending' [pending|approved|rejected|done], decided_by fk users null, decided_at null)`
  - `agent_events(agent, type, summary string500, payload json null, created_at index)`
  - `reports(date date unique, body longText)`
- Models cast `payload` to array and `consent_at`/`decided_at` to datetime. `Conversation hasMany ChatMessage`.

- [ ] **Step 1: Write the failing test** `SchemaTest`: `it('seeds a demo owner and knowledge base')` → after `$this->seed(DemoSeeder::class)`, assert `User::where('email','owner@example.test')->exists()` and `KnowledgeEntry::where('is_active',true)->count() >= 6` with at least one entry in each of `faq`, `pricing`, `policy`, `brand_voice`.
- [ ] **Step 2:** Run `cd api; ./vendor/bin/pest --filter=SchemaTest`. Expected: FAIL.
- [ ] **Step 3:** Implement the migrations, models, config and `DemoSeeder`. The owner is `owner@example.test` with password `password`, documented as local-only. The knowledge base is fictional bike-repair content: opening hours, prices per repair with euro amounts, repair duration, warranty/return policy, brand voice and contact instructions. `.env.example` uses SQLite with placeholder values `BD_WIDGET_KEY=change-me-widget-key` and `BD_SERVICE_TOKEN=change-me-service-token`, and `MAIL_MAILER=log`. CORS: paths `api/*`, `sanctum/csrf-cookie`, `login`, `logout`; origins from config; `supports_credentials=true`. `SANCTUM_STATEFUL_DOMAINS=localhost:5173`.
- [ ] **Step 4:** Run `./vendor/bin/pest`. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(api): laravel scaffold, schema and demo seed`

## Task 3: Service endpoints for the agents

**Files:**
- Create: `api/app/Http/Middleware/ServiceToken.php`, `api/app/Http/Controllers/Service/{KnowledgeController,EventController,ConversationController,ActionController}.php`
- Modify: `api/routes/api.php`
- Test: `api/tests/Feature/ServiceApiTest.php`

**Interfaces:** Produces the "Agents → Laravel" rows of the contract. `ServiceToken` compares with `hash_equals` against `config('blackdivision.service_token')` and returns 401 when the token is wrong, missing or the config is empty.

- [ ] **Step 1: Write failing tests:**
  - `rejects requests without the service token` (401 on all five routes)
  - `lists only active knowledge` (inactive entry absent)
  - `stores an event` (201, row exists)
  - `filters events by since and type`
  - `returns a conversation with messages in order`
  - `creates a kb_suggestion action with status pending and proposed_by from the request`
  - `rejects action types other than kb_suggestion` (422)
- [ ] **Step 2:** Run `./vendor/bin/pest --filter=ServiceApiTest`. Expected: FAIL.
- [ ] **Step 3:** Implement the middleware, controllers and route group `prefix('service')->middleware(ServiceToken::class)`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): service endpoints for the agent team`

## Task 4: AgentClient

**Files:**
- Create: `api/app/Services/Agents/AgentClient.php`, `AgentChatResult.php` (readonly: `string $decision, string $reply, float $confidence, array $flags, ?string $suggestedReply`), `AgentUnavailable.php` (exception)
- Test: `api/tests/Unit/AgentClientTest.php`

**Interfaces:**
- Produces:
  - `AgentClient::chat(Conversation $c, string $message): AgentChatResult`
  - `AgentClient::contact(ContactSubmission $s): ?string` (suggested reply, or null on failure)
  - `AgentClient::report(CarbonImmutable $date): string`
- All use `Http::withHeaders(['X-Service-Token'=>…])->timeout(config('blackdivision.agents_timeout'))`. `chat` and `report` throw `AgentUnavailable` on connection errors, timeouts and non-2xx responses.

- [ ] **Step 1: Write failing tests** with `Http::fake`:
  - `maps a chat response` (decision/reply/flags mapped)
  - `throws AgentUnavailable on 500`
  - `throws AgentUnavailable on connection error` (`Http::fake(fn() => throw new ConnectionException)`)
  - `sends the service token header` (`Http::assertSent`)
  - `contact returns null on failure`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): http client for the agent service`

## Task 5: Widget config + contact form

**Files:**
- Create: `api/app/Http/Middleware/WidgetKey.php`, `api/app/Http/Controllers/Public/{WidgetConfigController,ContactController}.php`, `api/app/Http/Requests/ContactRequest.php`
- Modify: `api/routes/api.php`, `api/bootstrap/app.php` (rate limiters `chat` 20/min, `contact` 5/min per IP)
- Test: `api/tests/Feature/ContactFormTest.php`, `api/tests/Feature/WidgetConfigTest.php`

**Interfaces:**
- Consumes: `AgentClient::contact`.
- Produces: `POST /api/contact`. It stores a `ContactSubmission` with `consent_at=now()`, posts an `agent_events` row (`agent=api, type=contact.submitted`), calls `AgentClient::contact`, and creates an `Action{type: email_reply, proposed_by: commander, payload:{contact_submission_id, to, subject:"Re: je bericht aan {business_name}", suggested_reply}}`. When the agents fail, `suggested_reply` is `""` and `reason` is `"agents unavailable, write reply manually"`.

- [ ] **Step 1: Write failing tests:**
  - `requires consent` (consent false/missing → 422, nothing stored)
  - `validates name and email and message` (email invalid → 422; message > 5000 → 422)
  - `stores submission and creates pending email_reply action`
  - `still creates an action when agents are down`
  - `sends no mail on submit` (`Mail::fake(); Mail::assertNothingSent()`)
  - `widget config returns branding for the right key and 403 otherwise`
  - `contact endpoint is throttled after 5 requests per minute` (6th → 429)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): widget config and contact form intake`

## Task 6: Public chat, handoff form, polling

**Files:**
- Create: `api/app/Http/Controllers/Public/ChatController.php`, `api/app/Http/Requests/{ChatMessageRequest,HandoffContactRequest}.php`, `api/app/Services/Chat/ChatService.php`, `api/lang/{nl,en}/chat.php` (handoff and limit texts)
- Test: `api/tests/Feature/ChatTest.php`

**Interfaces:**
- Consumes: `AgentClient::chat`, `WidgetKey` middleware.
- Produces: `ChatService::handle(string $sessionId, string $message): array` (the contract response).

Rules, in order:
1. Find or create the conversation by `session_id` and store the visitor message.
2. If `message_count >= 30`, return a handoff using the `limit` text without calling the agents.
3. If the conversation is already `handoff`, return status `handoff` with the `already_handed_off` text, `show_handoff_form = visitor_email === null`, and create no new action.
4. Otherwise call the agents. `answer` → store the bot message and return `answered`.
5. `handoff` or `AgentUnavailable` → set `status=handoff`, store the bot message with the handoff text, and create `Action{type: chat_handoff, proposed_by: commander, reason: flags joined or "agents unavailable", payload:{conversation_id, question, suggested_reply}}`.

Handoff text (`nl`): "Daar kijkt een collega even naar. Laat hieronder je naam en e-mailadres achter, dan krijg je zo snel mogelijk antwoord, hier in de chat en per mail."

- [ ] **Step 1: Write failing tests:**
  - `test_chat_answers_when_agents_answer`
  - `test_chat_hands_off_and_creates_action`
  - `test_chat_falls_back_to_handoff_when_agents_unreachable` (Review Focus 2: `Http::fake` throws ConnectionException → 200, status handoff, 1 action)
  - `test_chat_rejects_empty_and_too_long` (Review Focus 1: `"   "` → 422, 1001 chars → 422)
  - `test_chat_rejects_wrong_widget_key` (403)
  - `test_thirty_message_limit_skips_agents` (`Http::assertNothingSent` on the 31st)
  - `test_already_handed_off_conversation_creates_no_second_action`
  - `test_handoff_contact_requires_consent_and_stores_name_email`
  - `test_polling_returns_only_bot_and_owner_messages_after_id`
  - `test_polling_with_wrong_session_returns_404` (Review Focus 5)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The session id is validated as `required|string|between:16,64|regex:/^[A-Za-z0-9-]+$/`; the message is trimmed and `required|string|max:1000`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): public chat with handoff and polling`

## Task 7: Owner auth + read/CRUD endpoints

**Files:**
- Create: `api/app/Http/Controllers/Auth/{SessionController,TokenController}.php`, `api/app/Http/Controllers/Owner/{MeController,KnowledgeController,ConversationController,ContactSubmissionController,EventController}.php`, `api/app/Http/Requests/KnowledgeRequest.php`
- Modify: `api/routes/web.php` (`POST /login`, `POST /logout`), `api/routes/api.php` (group `auth:sanctum`)
- Test: `api/tests/Feature/OwnerAuthTest.php`, `api/tests/Feature/OwnerReadApiTest.php`

**Interfaces:** Produces the Owner rows of the contract except actions and reports.

- [ ] **Step 1: Write failing tests:**
  - `issues a token for valid credentials and 422 otherwise`
  - `session login works for the spa` (`$this->postJson('/login', …)`, then `getJson('/api/me')` → 200)
  - `owner routes require auth` (401)
  - `knowledge crud validates category`
  - `conversations show messages in order`
  - `lists are paginated newest first`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): owner auth and read endpoints`

## Task 8: Approval queue

**Files:**
- Create: `api/app/Http/Controllers/Owner/ActionController.php`, `api/app/Services/Approvals/ActionExecutor.php`, `api/app/Mail/ReplyMail.php` (plain-text Markdown mailable; the subject comes from the payload or "Antwoord van {business_name}")
- Test: `api/tests/Feature/ApprovalTest.php`

**Interfaces:**
- Produces: `ActionExecutor::approve(Action $a, User $by, ?string $text): Action` and `reject(Action $a, User $by, string $reason): Action`. Both run in `DB::transaction` with `lockForUpdate()` and throw `ActionNotPending` (→ 409) when the status is not `pending`.
- On approve:
  - `chat_handoff`: store a `ChatMessage{role: owner, text: $text ?? suggested_reply}`. If the conversation has a `visitor_email`, send `ReplyMail` to it. Then set the conversation status to `open`.
  - `email_reply`: send `ReplyMail` to `payload.to` and set the submission status to `answered`.
  - `kb_suggestion`: create an active `KnowledgeEntry{category: faq}` from the payload.
  - Then set `status=done, decided_by, decided_at`.
- An empty final text (both `$text` and `suggested_reply` empty) → 422.

- [ ] **Step 1: Write failing tests:**
  - `approving a chat handoff adds an owner message and mails the visitor` (`Mail::fake`, `assertSent(ReplyMail::class, 1)`)
  - `approving a handoff without visitor email adds the message and sends no mail`
  - `approving an email_reply mails the submitter and marks it answered`
  - `owner can edit the text before approving`
  - `approving a kb_suggestion creates an active faq entry`
  - `reject requires a reason and has no side effects`
  - `test_second_approve_returns_409_and_sends_once` (Review Focus 4)
  - `empty final text returns 422`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): approval queue with idempotent execution`

## Task 9: Morning report, prune, schedule

**Files:**
- Create: `api/app/Console/Commands/{MorningReport,Prune}.php`, `api/app/Http/Controllers/Owner/ReportController.php`
- Modify: `api/routes/console.php` (schedule), `api/routes/api.php`
- Test: `api/tests/Feature/ReportAndPruneTest.php`

**Interfaces:**
- Consumes: `AgentClient::report`.
- Produces:
  - `blackdivision:morning-report {--date=}`: the default date is today in `Europe/Amsterdam`. It upserts the `reports` row by date. When the agents are unavailable it stores a fallback report built in PHP (counts of chats, handoffs, contact submissions and pending actions for the last 24 h) and the command still exits 0.
  - `blackdivision:prune`: deletes `conversations` (cascading to messages), `contact_submissions` and `agent_events` older than `retention_days`. It never deletes pending actions' targets, and prints the counts.
  - Schedule: report `dailyAt('07:00')->timezone('Europe/Amsterdam')`, prune `daily()`.

- [ ] **Step 1: Write failing tests:**
  - `report command stores markdown from agents`
  - `report command stores fallback when agents are down`
  - `generate endpoint creates today's report`
  - `prune removes only rows older than 90 days`
  - `prune keeps conversations with a pending action`
  - `schedule contains both commands at the right times` (inspect `Schedule::events()` expressions: `0 7 * * *` with timezone `Europe/Amsterdam`)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the whole `./vendor/bin/pest`. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(api): morning report, retention prune and schedule`

---

# Phase B — `agents/` (Python). Precondition: `python --version` prints 3.12.x

## Task 10: Package scaffold, settings, message bus

**Files:**
- Create: `agents/pyproject.toml` (project `blackdivision-agents`, deps above, `[tool.pytest.ini_options] asyncio_mode="auto"`), `agents/.env.example`, `agents/src/blackdivision/{__init__,config,bus}.py`
- Test: `agents/tests/test_bus.py`

**Interfaces:**
- Produces:
  - `Settings(BaseSettings)` with fields: `laravel_url="http://127.0.0.1:8000"`, `service_token: str`, `llm_provider: Literal["fake","anthropic"]="fake"`, `anthropic_api_key: str|None=None`, `anthropic_model="claude-haiku-5-5"`, `llm_daily_limit=500`, `confidence_threshold=0.7`, `kb_min_score=0.5`, `kb_cache_ttl=60`, `bus_timeout=5.0`, `business_language: Literal["nl","en"]="nl"`, `predictor_llm_check=True`, `repeat_threshold=3`, `repeat_window_days=7`; plus `get_settings() -> Settings`.
  - `Message` dataclass: `sender, recipient, type, payload: dict`, plus defaults `id` (uuid4 hex), `reply_to: str|None`, `created_at` (UTC).
  - `Bus`: `subscribe(agent: str, handler: Callable[[Message], Awaitable[dict|None]]) -> None`, `add_observer(fn: Callable[[Message], Awaitable[None]]) -> None`, `async publish(msg: Message) -> None`, `async request(sender, recipient, type, payload, timeout: float) -> dict`. `request` raises `BusTimeout` and `UnknownRecipient`. Observer errors are logged and never raised.

- [ ] **Step 1: Write failing tests:**
  - `test_request_returns_handler_result`
  - `test_request_times_out` (handler sleeps 0.2, timeout 0.05 → `BusTimeout`)
  - `test_unknown_recipient_raises`
  - `test_observers_see_every_message_and_their_errors_are_swallowed`
- [ ] **Step 2:** Run `cd agents; python -m venv .venv; .venv\Scripts\pip install -e .[dev]; .venv\Scripts\pytest tests/test_bus.py -v`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(agents): settings and message bus`

## Task 11: Knowledge search + grounding check

**Files:**
- Create: `agents/src/blackdivision/{text,kb,grounding}.py`
- Test: `agents/tests/test_kb.py`, `agents/tests/test_grounding.py`

**Interfaces:**
- Produces:
  - `text.tokenize(s: str) -> list[str]`: lowercase, strips accents, splits on non-alphanumerics, drops the NL+EN stopword list in `text.STOPWORDS`.
  - `text.question_key(s) -> str`: `" ".join(sorted(set(tokenize(s))))`.
  - `KnowledgeEntry(id:int, title:str, body:str, category:str)`, `Hit(entry, score: float)`.
  - `KnowledgeBase(loader: Callable[[], Awaitable[list[KnowledgeEntry]]], ttl: int, clock: Callable[[], float] = time.monotonic)` with `async search(query: str, k: int = 3) -> list[Hit]`: BM25Okapi over `title + body`, only hits with score > 0, reloading when the ttl has expired.
  - `grounding.extract_facts(text: str) -> set[str]`, `grounding.ungrounded(answer: str, sources: list[str]) -> list[str]`.
- Number normalisation: strip `€`, `euro`, trailing `,-`/`.-`; `,` as the decimal separator; drop trailing zeros (`45,00`→`45`, `12,50`→`12.5`). Times `HH:MM` stay as they are. Percentages keep `%`.

- [ ] **Step 1: Write failing tests:**
  - `test_search_ranks_matching_entry_first`
  - `test_search_returns_empty_for_unrelated_query`
  - `test_cache_reloads_after_ttl` (fake clock)
  - `test_dutch_number_formats_match` (Review Focus 3: `ungrounded("Dat kost € 45,-", ["Prijs: 45 euro"]) == []`, `ungrounded("12,50", ["12.50"]) == []`)
  - `test_unknown_amount_is_flagged` (`ungrounded("Dat kost 60 euro", ["45 euro"]) == ["60"]`)
  - `test_times_and_percentages`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(agents): bm25 knowledge search and grounding check`

## Task 12: LLM providers + daily budget

**Files:**
- Create: `agents/src/blackdivision/llm/{__init__,base,fake,anthropic_provider,budget}.py`
- Test: `agents/tests/test_llm.py`

**Interfaces:**
- Produces:
  - `LLMProvider` Protocol: `async complete(task: Literal["answer","check","reply","report"], system: str, user: str) -> str`.
  - `FakeProvider` (deterministic):
    - `answer` → the first sentence of the first block in `user` that starts with `SOURCE:`.
    - `check` → `"1.0"`.
    - `reply` → the polite draft from `FAKE_REPLY[lang]`, which contains no digits.
    - `report` → `"# Rapport\n" + "\n".join("- " + line for each non-empty line of user)`.
  - `AnthropicProvider(api_key, model, client=None)` uses `anthropic.AsyncAnthropic().messages.create(model, max_tokens=600, system, messages=[{"role":"user","content":user}])` and returns the joined text blocks. **Load the `claude-api` skill before writing this file** and follow it for SDK usage.
  - `BudgetedProvider(inner, daily_limit, today: Callable[[], date])` raises `BudgetExceeded` on call `daily_limit + 1` of a day and resets when the date changes.
  - `make_provider(settings) -> LLMProvider` wraps the chosen provider in a budget.

- [ ] **Step 1: Write failing tests:**
  - `test_fake_answer_uses_first_source_sentence`
  - `test_fake_reply_has_no_digits`
  - `test_budget_blocks_after_limit_and_resets_next_day`
  - `test_anthropic_provider_sends_model_and_returns_text` (respx mock of `https://api.anthropic.com/v1/messages`)
  - `test_make_provider_defaults_to_fake`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(agents): llm providers with offline fake and daily budget`

## Task 13: Laravel client + tool registry

**Files:**
- Create: `agents/src/blackdivision/{laravel,tools}.py`
- Test: `agents/tests/test_laravel_client.py`, `agents/tests/test_tools.py`

**Interfaces:**
- Produces:
  - `LaravelClient(base_url: str, token: str, client: httpx.AsyncClient|None=None)` with:
    - `async knowledge() -> list[KnowledgeEntry]`
    - `async events(since: datetime, type: str|None=None) -> list[dict]`
    - `async conversation(id: int) -> dict`
    - `async post_event(agent, type, summary, payload=None) -> None`: logs and swallows `httpx.HTTPError`.
    - `async propose_action(type, payload, proposed_by, reason) -> None`
  - `Tool(name, description, input_schema: dict, func: Callable[..., Awaitable[Any]])`.
  - `ToolRegistry` with `register(tool)`, `grant(agent, *names)`, `async call(agent, name, **kwargs) -> Any` (raises `ToolNotAllowed` or `UnknownTool`), and `describe(agent) -> list[dict]`.
  - `build_registry(laravel, kb) -> ToolRegistry` registers `kb_search`, `get_conversation`, `propose_action`, `log_event` and `recent_events`, and grants:
    - tracker: `log_event, recent_events, get_conversation`
    - predictor: `kb_search`
    - commander: all five

- [ ] **Step 1: Write failing tests:**
  - `test_client_sends_token_and_parses_knowledge` (respx)
  - `test_post_event_swallows_network_errors`
  - `test_predictor_cannot_call_propose_action` (`ToolNotAllowed`)
  - `test_describe_lists_only_granted_tools`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(agents): laravel client and shared tool registry`

## Task 14: Tracker, Predictor, Commander, team wiring, FastAPI app

**Files:**
- Create: `agents/src/blackdivision/agents/{__init__,tracker,predictor,commander}.py`, `agents/src/blackdivision/{team,app}.py`, `agents/src/blackdivision/texts.py` (`HANDOFF_TEXT`, `FAKE_REPLY` per language)
- Test: `agents/tests/test_predictor.py`, `agents/tests/test_commander.py`, `agents/tests/test_app.py`, `agents/tests/conftest.py` (fixtures: fake Laravel via respx with the seed-like knowledge, `FakeProvider`)

**Interfaces:**
- Consumes: Tasks 10–13.
- Produces:
  - **Tracker** (bus name `tracker`) handles:
    - `ingest_chat {conversation_id, session_id, message}` → logs `chat.received`, returns `{"question_key"}`.
    - `mark_unanswered {question_key, message}` → logs `chat.unanswered` with `payload.question_key`, then counts `chat.unanswered` events with that key in the last `repeat_window_days`, and returns `{"repeat_count"}`.
    - `ingest_contact {...}` → logs `contact.received`.
  - **Predictor** (`predictor`) handles `score {message}` → `{"intent","urgency","sentiment","flags","confidence","sources":[{id,title,body}]}`.
    - `detect_flags(text) -> list[str]` uses NL+EN keyword lists for `refund, complaint, personal_data, legal, angry, asks_for_human`.
    - `coverage(question_tokens, hits) -> float` is the share of question tokens that appear in the top 3 hits.
    - Confidence = `coverage`; if `predictor_llm_check`, it becomes `min(coverage, float(llm.complete("check", …)))`. It is 0 when there is no hit with `score >= kb_min_score`.
    - `intent` = the top hit's category or `"unknown"`. `urgency` is `high` on urgent words; `sentiment` is `negative` when the `angry` or `complaint` flag is set.
  - **Commander** (`commander`):
    - `async handle_chat(conversation_id, session_id, message) -> ChatResult` (dataclass `decision, reply, confidence, flags, suggested_reply`). It asks Tracker and then Predictor over the bus. It answers only if there are no flags, `confidence >= confidence_threshold` and `llm.complete("answer")` passes `ungrounded(...) == []` against the source bodies. Otherwise it hands off, with `reply = HANDOFF_TEXT[lang]` and `suggested_reply = llm.complete("reply")`, and sends `mark_unanswered`. If `repeat_count >= repeat_threshold` and there is no earlier `kb_suggestion.proposed` event with that key, it calls `propose_action("kb_suggestion", {title, body, question_key})` and logs `kb_suggestion.proposed`. `BusTimeout` or `BudgetExceeded` → handoff with `flags=["system"]`.
    - `async handle_contact(submission: dict) -> dict` returns `{"suggested_reply","flags"}`.
    - `async morning_report(day: date) -> str` reads the events of the last 24 h through `recent_events` and calls `llm.complete("report")`.
  - `Team` dataclass `(bus, registry, tracker, predictor, commander, llm)`, built by `build_team(settings, laravel=None, llm=None) -> Team`. A bus observer mirrors every message to `post_event(agent=sender, type="bus."+type, summary=f"{sender}→{recipient}")`.
  - `create_app(team: Team|None=None) -> FastAPI` implements the "Laravel → agents" contract rows with a token dependency that returns 401. Run with `uvicorn blackdivision.app:app --port 8100`.

- [ ] **Step 1: Write failing tests:**
  - `test_flags_detect_refund_in_dutch` (`"ik wil mijn geld terug"` → `refund`)
  - `test_confidence_zero_without_hits`
  - `test_answers_grounded_question` (opening hours → `decision=="answer"`, reply text from the source)
  - `test_hands_off_on_flag` (refund → handoff, `suggested_reply` not empty)
  - `test_hands_off_when_answer_invents_a_number` (stub LLM answers "Dat kost 99 euro" → handoff)
  - `test_hands_off_when_budget_exceeded`
  - `test_third_repeat_proposes_kb_suggestion_once` (respx: `POST /api/service/actions` called once across 4 repeats)
  - `test_report_contains_event_lines`
  - `test_app_rejects_bad_token` (401)
  - `test_app_chat_matches_contract_shape`
  - `test_health_reports_provider`
- [ ] **Step 2:** Run `.venv\Scripts\pytest -v`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the whole suite. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(agents): tracker, predictor and commander behind a fastapi service`

---

# Phase C — `web/` (React)

## Task 15: Web scaffold, API client, demo site with chat widget + contact form

**Files:**
- Create via `npm create vite@latest web -- --template react-ts`, then add Tailwind, react-router, Vitest + Testing Library + jsdom.
- Create:
  - `web/.env.example` (`VITE_API_URL=` empty = same origin via proxy, `VITE_WIDGET_KEY=change-me-widget-key`, `VITE_BRAND_NAME=Black Division`)
  - `web/vite.config.ts` (proxy `/api`, `/sanctum`, `/login`, `/logout` → `http://127.0.0.1:8000`)
  - `web/src/lib/api.ts`
  - `web/src/widget/{ChatWidget.tsx,HandoffForm.tsx,useChat.ts}`
  - `web/src/demo/{DemoPage.tsx,ContactForm.tsx}`
- Test: `web/src/widget/ChatWidget.test.tsx`, `web/src/demo/ContactForm.test.tsx`

**Interfaces:**
- Produces:
  - `api.ts`: `apiFetch<T>(path, init?) -> Promise<T>`, which sends credentials, fetches the XSRF cookie once and throws `ApiError{status, body}`.
  - `useChat(key: string)` returns `{messages, status, send(text), submitHandoff(name,email,consent), sending}`. The session id is `crypto.randomUUID()` stored in `sessionStorage`. It polls `GET /api/chat/{id}/messages` every 10 s, only while `status === "handoff"`.
- The demo page (`/demo`) shows the fictional business, contact instructions (hours, address placeholder, "chat or form"), a `ContactForm` with a required consent checkbox and privacy text, and a floating `ChatWidget`.
- **UI design:** follow the `website-design-flow` skill (steps A–C) for this page and the portal. Use the dark "premium" look and Black Division branding from `VITE_BRAND_NAME`. Copy no existing brand.

- [ ] **Step 1: Write failing tests** (mock `fetch`):
  - `disables send for blank input` (Review Focus 1)
  - `shows bot reply after send`
  - `shows handoff form when api says show_handoff_form`
  - `polls only while handoff` (fake timers: 0 poll calls before handoff, 1 after 10 s)
  - `contact form blocks submit without consent`
  - `contact form shows success after 201 and the field errors after 422`
- [ ] **Step 2:** Run `cd web; npx vitest run`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat(web): demo site with chat widget and contact form`

## Task 16: Owner portal

**Files:**
- Create: `web/src/portal/{PortalLayout,LoginPage,InboxPage,ActionCard,ConversationsPage,SubmissionsPage,KnowledgePage,ReportsPage,ActivityPage}.tsx`, `web/src/portal/auth.tsx` (context: `user, login(email,pw), logout()`)
- Test: `web/src/portal/InboxPage.test.tsx`, `web/src/portal/LoginPage.test.tsx`

**Interfaces:**
- Consumes: the Owner contract rows and `apiFetch`.
- Produces: routes `/portal/login`, `/portal` (inbox), `/portal/conversations[/:id]`, `/portal/submissions`, `/portal/knowledge`, `/portal/reports`, `/portal/activity`. Unauthenticated users are sent to login.
- `ActionCard` shows the type, the reason and an editable textarea prefilled with `suggested_reply`, plus Approve and Reject buttons; Reject asks for a reason. A 409 shows "Al afgehandeld" and refreshes the list.

- [ ] **Step 1: Write failing tests:**
  - `login redirects to inbox on success and shows error on 422`
  - `inbox lists pending actions`
  - `approve sends edited text`
  - `reject requires a reason`
  - `409 shows already handled and refetches`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): owner portal with approval inbox`

## Task 17: Embeddable widget build

**Files:**
- Create: `web/vite.widget.config.ts` (lib mode, entry `src/widget/embed.tsx`, output `dist-widget/widget.js`, IIFE, CSS inlined), `web/src/widget/embed.tsx`, `web/public/embed-test.html`
- Modify: `web/package.json` (script `build:widget`)
- Test: `web/src/widget/embed.test.tsx`

**Interfaces:** `<script src=".../widget.js" data-key="…" data-api="https://…"></script>` mounts `ChatWidget` into a shadow root that it appends to `body`.

- [ ] **Step 1: Write the failing test** `mounts into a shadow root using data-key and data-api`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` and `npm run build:widget`. Expected: PASS, and `dist-widget/widget.js` exists.
- [ ] **Step 5: Commit** `feat(web): embeddable widget bundle`

---

# Phase D — `mobile/` (Expo)

## Task 18: Owner app

**Files:**
- Create via `npx create-expo-app@latest mobile --template default` (TypeScript, expo-router), then add `expo-secure-store`, `jest-expo` and `@testing-library/react-native`.
- Create:
  - `mobile/.env.example` (`EXPO_PUBLIC_API_URL=http://192.168.x.x:8000`, `EXPO_PUBLIC_BRAND_NAME=Black Division`)
  - `mobile/lib/{api.ts,auth.tsx}`
  - `mobile/app/{_layout,login,index,action/[id],report,activity}.tsx`
- Test: `mobile/__tests__/{login,inbox}.test.tsx`

**Interfaces:**
- Consumes: `POST /api/auth/token` (with `device_name` from `expo-device` or `"expo"`) and the owner action, report and event endpoints with a bearer token.
- Produces: the token stored under the SecureStore key `bd_token`. A 401 clears it and goes to login. The inbox has pull-to-refresh, a report screen with a "generate now" button (`POST /api/reports/generate`), and Approve/Reject with the same rules as the web `ActionCard` (409 → "Al afgehandeld").

- [ ] **Step 1: Write failing tests:**
  - `login stores token and navigates`
  - `login shows error on 422`
  - `inbox renders pending actions`
  - `approve calls endpoint once even on double tap` (the button is disabled while the request runs)
  - `401 clears token`
- [ ] **Step 2:** Run `cd mobile; npx jest`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): owner app for approvals and morning report`

---

# Phase E — Docs, CI, end-to-end check, push

## Task 19: README, docs, CI

**Files:**
- Create:
  - `README.md` (full)
  - `docs/architecture.md` (Mermaid diagram + chat flow sequence)
  - `docs/business-model-canvas.md`
  - `docs/privacy.md` (AVG: what is collected, consent, 90-day retention, `verwerkersovereenkomst` needed per client, mail log driver)
  - `.github/workflows/ci.yml`
- Modify: none.

**Interfaces:**
- **CI:** four jobs on push/PR to `main`:
  - `api`: PHP 8.4, `composer install`, copy `.env.example`, `php artisan key:generate`, `./vendor/bin/pest`
  - `agents`: Python 3.12, `pip install -e .[dev]`, `pytest`
  - `web`: Node 24, `npm ci`, `npx tsc --noEmit`, `npx vitest run`, `npm run build:widget`
  - `mobile`: Node 24, `npm ci`, `npx tsc --noEmit`, `npx jest --ci`
- **README sections:**
  - pitch
  - badges (CI)
  - architecture diagram
  - features
  - quickstart for Windows: Herd + `winget install Python.Python.3.12` + Node, then the four start commands: `php artisan serve --host=0.0.0.0`, `php artisan schedule:work`, `uvicorn blackdivision.app:app --port 8100`, `npm run dev`
  - Expo Go on the same Wi-Fi
  - tests
  - safety rules (approval before anything reaches a customer, no live LLM in tests)
  - roadmap (trading research in paper mode, KDP, media pipeline, dropshipping, idea generation, engineering agents)
  - "all rights reserved, licence to be decided"
- **Business model canvas:** the nine blocks for "AI customer service for small Dutch businesses, run through an eenmanszaak". Run the text through the `no-ai-slop` skill.

- [ ] **Step 1:** Write the docs and the workflow.
- [ ] **Step 2:** Verify: `npx --yes @action-validator/cli .github/workflows/ci.yml` passes (or, if unavailable, `python -c "import yaml,sys;yaml.safe_load(open(sys.argv[1]))" .github/workflows/ci.yml`). All four local suites still pass.
- [ ] **Step 3: Commit** `docs: readme, architecture, business model canvas, privacy; ci`

## Task 21: Security hardening (OWASP Top 10)

**Files:**
- Create: `api/app/Http/Middleware/SecurityHeaders.php`, `docs/security.md`
- Modify: `api/bootstrap/app.php` (append SecurityHeaders globally), `.github/workflows/ci.yml` (`composer audit`, `npm audit --audit-level=high` for web and mobile, `pip-audit` for agents), `api/.env.example` (`APP_DEBUG=false` note for production)
- Test: `api/tests/Feature/SecurityTest.php`

**Interfaces:** `SecurityHeaders` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` on API responses, and `Strict-Transport-Security` only when the request is HTTPS.

- [ ] **Step 1: Write failing tests:** `api responses carry the security headers`, `hsts only over https`, `owner endpoints never leak password or remember_token`, `validation errors do not echo stack traces when debug is off`, `service endpoints reject the widget key and public endpoints reject the service token` (no key confusion).
- [ ] **Step 2:** Run `./vendor/bin/pest --filter=SecurityTest`. Expected: FAIL.
- [ ] **Step 3:** Implement the middleware and CI audit steps. Write `docs/security.md`: one row per OWASP Top 10 (2021) item (A01–A10) → measure in this repo → test or check that proves it.
- [ ] **Step 4:** Run all four suites plus `composer audit`. Expected: PASS, no high/critical advisories.
- [ ] **Step 5: Commit** `feat(security): owasp top 10 hardening`

## Task 20: End-to-end check and push

- [ ] **Step 1:** Start `php artisan migrate:fresh --seed && php artisan serve`, `uvicorn … --port 8100` (fake provider) and `npm run dev`, each as its own background process.
- [ ] **Step 2:** In the built-in browser, on `/demo`:
  - ask the opening-hours question → expect a bot answer;
  - ask "ik wil mijn geld terug" → expect the handoff text and the form;
  - fill in the form with a test name and `visitor@example.test`.
- [ ] **Step 3:** In `/portal` (owner@example.test), approve the handoff with edited text. Expect the owner message in the chat within 10 s, and a `ReplyMail` entry in `api/storage/logs/laravel.log`.
- [ ] **Step 4:** Submit the contact form, approve it, and check the log mail. Click "generate now" for the report and check that it lists the events.
- [ ] **Step 5:** Screenshot the demo and the portal. Run `git status`. Check that no `.env` or secrets are tracked: `git ls-files | Select-String "\.env$"` shows nothing.
- [ ] **Step 6:** Run `git push -u origin main` (Trevino gave the go-ahead for this repo). Report the commit range pushed.
- [ ] **Step 7:** Report exactly what was verified and what was not: the mobile app on a real phone, a live Claude API call and real SMTP are **not** verified unless Trevino does them.
