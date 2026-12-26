# Security: OWASP Top 10 (2021) mapping

How Black Division handles each OWASP Top 10 risk, and what proves it. Tests live in
`api/tests/Feature`, `agents/tests`, `web/src/**/*.test.tsx` and `mobile/__tests__`.

| # | Risk | Measure in this repo | Proof |
|---|---|---|---|
| A01 | Broken access control | Role-based access (viewer, manager, director, owner) with one Gate per ability (`User::ABILITIES`) on every acting route; a level per department (none, view, edit, lead) decided in one class (`Services/Departments/Access`) and asked by every route inside a department, lists leave out the rest; visitors only reach their own chat (session id checked with `hash_equals`, mismatch = 404); agents only get the tools granted to them; widget key and service token are separate secrets | `RouteAccessTest` (walks over every route; a new route without a place in its list fails), `DepartmentAccessTest`, `RolesTest`, `ChatTest::test_polling_with_wrong_session_returns_404`, `SecurityTest` (key confusion), `agents/tests/test_tools.py` |
| A02 | Cryptographic failures | Passwords hashed (bcrypt via Laravel `hashed` cast); bearer tokens stored hashed by Sanctum; tokens on the phone in SecureStore (Keychain/Keystore); HSTS over HTTPS; no secrets in the repo (`.env` ignored, only `.env.example`) | `SecurityTest::sends hsts only over https`, `git ls-files` check in Task 20 |
| A03 | Injection | Eloquent / query builder only (bound parameters); every input validated by Form Requests or pydantic; React escapes all output (the report renderer builds elements, no `dangerouslySetInnerHTML`); prompts treat the visitor's message as data and the grounding check blocks invented numbers | `ContactFormTest`, `ChatTest`, `agents/tests/test_app.py::test_app_validates_input`, `test_grounding.py` |
| A04 | Insecure design | Human approval before anything reaches a customer by email; automatic chat answers only when grounded in the knowledge base; double approval blocked with a row lock (409) | `ApprovalTest::test_second_approve_returns_409_and_sends_once`, `test_commander.py` |
| A05 | Security misconfiguration | Strict security headers on every API response (CSP `default-src 'none'`, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy); CORS allow-list from `BD_ALLOWED_ORIGINS`; `APP_DEBUG=false` in production hides stack traces; FastAPI docs pages disabled | `SecurityTest` |
| A06 | Vulnerable components | `composer audit`, `npm audit --audit-level=high` (web, mobile) and `pip-audit` run in CI | `.github/workflows/ci.yml` |
| A07 | Identification and authentication failures | Login throttled to 5 attempts per minute per IP (session and token); failed logins logged; session id regenerated on login; new passwords: 12+ characters with letters and numbers; last owner cannot be demoted | `OwnerAuthTest`, `RolesTest` |
| A08 | Software and data integrity failures | Lock files committed (`composer.lock`, `package-lock.json`); CI installs from them (`composer install`, `npm ci`); the widget bundle is built from source in CI | CI workflow |
| A09 | Logging and monitoring failures | `agent_events` records every agent step, approval, rejection and role change; failed logins go to the Laravel log; the morning report summarises the last 24 hours | `ServiceApiTest`, `ApprovalTest`, `RolesTest` |
| A10 | Server-side request forgery | The API only calls the agent service URL from config; the agents only call Laravel and the Claude API from config; no endpoint fetches a user-supplied URL | code review: `AgentClient`, `LaravelClient` |

## Also

- **Uploads** (department boards): 8 MB, nine kinds, checked on content and not on what the browser says; stored under a
  random name on a private disk outside `public/`; given back only after the level check, as an attachment with `nosniff`.
  Office files are looked at for macros but never unpacked. A department has 500 MB for its files, deleted
  ones included. There is no virus scanner: open a file from somebody else with
  the same care as an email attachment. Proof: `BoardTest`.
- **Site text**: plain text only; the public route gives the published text and nothing else, without a cookie. The status
  and disclaimer of Trading cannot be edited. Proof: `DepartmentSectionTest`.
- **Knowledge of a department** never reaches the public chat, checked on both sides: `DepartmentSectionTest` and
  `agents/tests/teams/test_endpoint.py`.

- **Rate limits / cost**: public chat 20/min/IP, contact 5/min/IP, 30 messages per chat session, 500 LLM calls per day.
- **Privacy (AVG/GDPR)**: consent on every form, 90-day retention (`blackdivision:prune`), see `docs/privacy.md`.
- **Known, accepted**: the mobile dev toolchain (Expo/Jest) pulls in packages with *moderate* npm advisories (`glob`); they are build-time only and not in the app bundle. Re-check with `npm audit` after each Expo SDK update.

Found a security problem? Email the owner instead of opening a public issue.
