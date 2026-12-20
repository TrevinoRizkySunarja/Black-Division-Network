# Excel export and OTAP: design and contract

Date: 2026-12-20 · Status: approved by Trevino ("yes, excel export … swarm it and go thru OTAP") · Phase 2, module 3

## Excel export

### Why
The owner wants the data in Excel: for the accountant, for client reports, and to analyse trends outside
the portal.

### Decisions (designer's calls, correctable)
- Library: `openspout/openspout` (streams rows, low memory, MIT). One sheet per file, `.xlsx`.
- New ability `export-data` for **director and owner** only: exports contain personal data (names, emails,
  messages).
- Four exports: `conversations`, `forms`, `actions`, `kpis`.
- Date range `from` / `to` (YYYY-MM-DD, Europe/Amsterdam, inclusive), default the last 30 days,
  maximum 366 days, `from <= to`.
- Dutch column headers, dates as `dd-mm-jjjj hh:mm` in Europe/Amsterdam.
- **Formula injection guard (OWASP)**: every text cell that starts with `=`, `+`, `-`, `@`, a tab or a
  carriage return gets a leading `'`, so Excel never runs it as a formula.
- Each export is logged as an agent event `export.created` with type, row count and user id (no PII).
- Rate limit: 10 exports per minute per user.

### Contract: `GET /api/exports/{type}` (ability `export-data`)
`type` ∈ `conversations | forms | actions | kpis`. Query: `from`, `to`.
Response: `200` with `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
`Content-Disposition: attachment; filename="black-division-{type}-{from}-{to}.xlsx"`.
422 on a bad type, bad dates, `from > to` or a range over 366 days. 403 without the ability.

Columns:
- `conversations`: Nr, Gestart, Status, Berichten, Naam bezoeker, E-mail bezoeker, Laatste vraag
- `forms`: Nr, Ontvangen, Soort (Contact/Chat), Status, Naam, E-mail, Bericht, Toegewezen aan
- `actions`: Nr, Aangemaakt, Soort, Status, Reden, Besloten op, Besloten door
  (reason = the agent's reason; never the owner's `decision_note`)
- `kpis`: one row per day: Datum, Gesprekken, Beantwoord, Overgedragen, Contactformulieren,
  Goedgekeurd, Afgewezen (same day buckets as the hub board)

### UI
- **Web** `/portal/exports` ("Exporteren", nav item only for `export-data`): pick the type, from/to with
  presets (7, 30, 90 days, dit jaar), a download button. The file is fetched as a blob with the session
  cookie and saved with the filename from `Content-Disposition`. Errors in Dutch.
- **App**: no export (files on a phone are clumsy); the app is user-tested on the Android emulator instead.

## OTAP (DTAP)

| Stage | Where | What has to pass |
|---|---|---|
| **O**ntwikkeling | feature branch, local servers | TDD per change; all four suites green locally |
| **T**est | GitHub Actions on every push and pull request | 4 suites + type-checks + builds + audits, **plus a smoke job** that boots the API (SQLite) and the agents (fake model) and runs a scripted end-to-end flow over HTTP |
| **A**cceptatie | local acceptance run with production-like settings | app on the Android emulator (Expo), portal and site in the browser at 390 px and 1440 px, light and dark, against the acceptance checklist in `docs/otap.md`; every finding fixed test-first |
| **P**roductie | `main` | only fast-forward merges of branches that passed T and A; release checklist in `docs/otap.md` (secrets, `APP_ENV=production`, migrations, first owner, SMTP, scheduler, backups) |

### Smoke test (T)
`scripts/smoke.py` (Python standard library only) against a running API: widget config; a chat that is
answered; a refund chat that is handed off; the handoff form; the contact form; owner token login; the
action list; approving the handoff (reply appears in the chat poll); `/api/stats`; `/api/forms`; an export
download (checks the xlsx zip signature); viewer cannot export (403). Exits non-zero on the first failure
with a clear message.
