# Hub board: design and plan

Date: 2026-12-20 · Status: approved by Trevino ("Yes, start hub board", outline shown in chat) · Phase 2, module 1

## Why
The owner (and every role) needs one screen that shows how the agents are doing right now: how many chats
came in, how many the bot answered by itself, what waits for approval, and the trend over two weeks. It
refreshes by itself, in the portal and in a compact form in the app.

## What it shows
- **KPI tiles (today, Europe/Amsterdam):** chats, answered by the bot, handed off to a person, contact forms,
  waiting for approval (with how many of those are older than 24 hours).
- **Progress rings (last 7 days):** auto-answer rate, approvals within 1 hour, handoffs resolved.
- **Columns chart:** per day for the last 14 days, answered vs handed off (stacked), contact forms as a
  separate series.
- **Kanban columns:** actions of the last 7 days in three columns: waiting, done, rejected (max 20 each).
- **Top unanswered questions:** the 5 most repeated unanswered questions of the last 7 days.
- Refreshes every 30 seconds while the page is visible. Every role may view it.
- **App:** compact screen with the tiles and the three rings, pull-to-refresh.

## Decided by the designer (correctable)
- "Answered" and "handed off" are counted from events Laravel itself records in `ChatService`
  (`agent=api`, `type=chat.answered` / `chat.handed_off`), so the numbers do not depend on the agent service.
- Charts are plain SVG components, no chart library (small bundle, strict CSP, theme tokens).
- No LLM-budget gauge: Laravel does not know the agents' call count; that comes with the upkeep agent.

## Contract: `GET /api/stats` (auth:sanctum, every role)

```json
{
  "generated_at": "2026-12-20T09:00:00+00:00",
  "today": { "chats": 12, "answered": 8, "handed_off": 4, "contact_forms": 2, "pending_actions": 3, "pending_older_than_24h": 1 },
  "rates": { "auto_answer": 0.67, "approved_within_1h": 0.5, "handoffs_resolved": 0.75 },
  "daily": [ { "date": "2026-12-07", "chats": 3, "answered": 2, "handed_off": 1, "contact_forms": 0 } ],
  "actions": {
    "pending":  [ { "id": 5, "type": "chat_handoff", "reason": "refund", "created_at": "...", "decided_at": null } ],
    "done":     [],
    "rejected": []
  },
  "top_unanswered": [ { "question": "Werken jullie ook in het weekend?", "count": 3 } ]
}
```

Rules:
- `daily` has exactly 14 entries, oldest first, dates in Europe/Amsterdam, days without data are zeros.
- `today.chats` = conversations created today; `answered` / `handed_off` = `chat.answered` / `chat.handed_off`
  events today; `contact_forms` = contact submissions created today; `pending_actions` = all pending actions.
- Rates are 0..1 floats rounded to 2 decimals, over the last 7 days; `null` when the denominator is 0.
  `auto_answer` = answered / (answered + handed_off). `approved_within_1h` = actions with status done whose
  `decided_at - created_at <= 60 min` / all done actions. `handoffs_resolved` = chat_handoff actions not
  pending / all chat_handoff actions.
- `actions.*`: created in the last 7 days, newest first, max 20 per column, only these fields.
- `top_unanswered`: `agent_events` of type `chat.unanswered` in the last 7 days grouped by
  `payload.question_key`, count desc, max 5; `question` = the most recent event summary with the prefix
  "Not answered automatically: " removed.
- No personal data in this endpoint (no names, emails or message bodies other than the top questions).

## Plan (parallel, one agent per part; no part touches another part's folder)
1. **api/**: record `chat.answered` / `chat.handed_off` events in `ChatService`; `Owner\StatsController`;
   route `GET /api/stats`; Pest tests for every rule above (`tests/Feature/StatsTest.php`).
2. **web/**: `src/portal/HubPage.tsx` with tiles, rings, stacked columns chart, kanban, top questions;
   SVG chart components in `src/portal/charts/`; 30 s polling only while visible; route `/portal/hub`,
   first item in the nav; Vitest tests.
3. **mobile/**: `src/screens/HubScreen.tsx` with tiles and rings (react-native-svg), pull-to-refresh, route
   `/hub` linked from the inbox header; Jest tests.
4. Integration (lead): all suites, browser check, review, commit, push.

## After review (2026-12-20)
- All figures are computed in the database with bounded results (hourly buckets mapped to Amsterdam days,
  grouped top questions, SQL duration check); indexes on `actions(status, created_at)` and
  `agent_events(type, created_at)`.
- The owner's rejection note is stored in `actions.decision_note`; `reason` keeps the agent's reason, so the
  board never shows free text the owner typed.
- Email addresses and phone numbers in top questions are masked.
- The web board refreshes when the tab becomes visible again and never runs two polls at once.
