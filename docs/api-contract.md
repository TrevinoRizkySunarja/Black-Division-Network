# API contract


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
