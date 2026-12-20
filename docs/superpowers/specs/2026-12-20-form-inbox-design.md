# Form inbox: design and contract

Date: 2026-12-20 · Status: approved by Trevino ("Yes, form inbox"; outline: all forms in one place, with
status and assignment to a team member) · Phase 2, module 2

## Why
Messages arrive through the contact form and through the handoff form in the chat. Today they sit in two
places and nobody owns them. The inbox puts every form in one list, gives each one a status, and lets the
team assign it to a person, in the portal and in the app.

## Decisions (designer's calls, correctable)
- One table: `contact_submissions` becomes the store for every form. New columns:
  `form` (`contact` | `handoff`; more forms later), `assigned_to` (users.id, nullable, null on user delete),
  `conversation_id` (nullable, null on delete), `updated_at` already exists.
  Statuses: `new` | `in_progress` | `answered` | `closed` | `spam` (existing rows keep `new`/`answered`).
- The handoff form in the chat now also creates a submission: `form=handoff`, name, email, consent time,
  `message` = the visitor's last question in that conversation (max 5000 chars), `conversation_id` set.
  Submitting the handoff form twice for one conversation updates that row instead of adding a second one.
- Approving an `email_reply` or a `chat_handoff` marks the linked submission `answered` (if it is not
  `closed`/`spam`).
- New ability `manage-forms` for manager, director and owner. Viewers can read but not change.
- Assignees: any user with `manage-forms`. Every change is logged as an agent event
  (`form.assigned`, `form.status_changed`) without personal data in the summary.
- Retention stays: `blackdivision:prune` deletes submissions older than 90 days (unless an open action
  needs them).

## Contract

### `GET /api/forms` (auth, every role)
Query: `status` (one of the statuses), `form` (`contact`|`handoff`), `assigned` (`me` | `unassigned` |
a user id), `q` (searches name, email and message, case-insensitive, max 100 chars), `page`.
Response: Laravel paginator JSON (20 per page, newest first) plus `counts`:
```json
{
  "data": [
    { "id": 12, "form": "handoff", "status": "new", "name": "Sam", "email": "sam@example.test",
      "message": "Ik wil mijn geld terug", "created_at": "...", "updated_at": "...",
      "conversation_id": 7, "assigned_to": { "id": 3, "name": "Mila" } }
  ],
  "current_page": 1, "last_page": 1, "total": 1,
  "counts": { "new": 4, "in_progress": 1, "answered": 9, "closed": 0, "spam": 2, "mine": 1, "unassigned": 3 }
}
```
`counts` ignore the `status` filter but respect nothing else (team-wide numbers); `mine` and `unassigned`
count only open items (`new` + `in_progress`). `assigned_to` is `null` or `{id, name}` (no email).

### `GET /api/forms/{id}` (auth, every role)
`{ "data": { ...same fields..., "actions": [ { "id", "type", "status" } ] } }` where actions are the
approval actions linked to this submission (`email_reply` via `contact_submission_id`, `chat_handoff` via
the same `conversation_id`).

### `PATCH /api/forms/{id}` (ability `manage-forms`)
Body: `status?` (one of the statuses), `assigned_to?` (user id with `manage-forms`, or `null`).
Returns `{ "data": {...} }`. 422 for an unknown status or an assignee without `manage-forms`.
`assigned_to: "me"` is not accepted; clients send their own id from `/api/me`.

### `GET /api/forms/assignees` (ability `manage-forms`)
`{ "data": [ { "id": 3, "name": "Mila" } ] }`: users with `manage-forms`, by name.

### `/api/me`
`abilities` now includes `manage-forms` for manager, director and owner.

## UI
- **Web** `/portal/forms` replaces the old "Formulieren" page (`/portal/submissions` redirects there).
  Tabs per status with counts, filter chips "Mijn formulieren" / "Niet toegewezen", a search box, form-type
  badge (Contact / Chat), a list on the left and a detail panel on the right with the message, the person,
  a link to the conversation, the linked actions, a status select and an assignee select ("Neem op mij"
  shortcut). Viewers see everything read-only.
- **App** `Formulieren` screen: segmented filter (Open / Mijn / Niet toegewezen), list with status chips,
  detail screen with "Neem op mij", status buttons, and the message. Pull-to-refresh.

## Plan (parallel, one agent per folder)
1. **api/**: migration, model, `FormController` (+ form request), ability, handoff + approval wiring,
   events, Pest tests for every rule above.
2. **web/**: `src/portal/FormsPage.tsx` (+ detail component), route and nav, Vitest tests.
3. **mobile/**: `src/screens/FormsScreen.tsx` + `FormDetailScreen.tsx`, routes, link from the inbox
   header, Jest tests.
4. Lead: integrate, all suites, browser check, review, push.

## After review (2026-12-20)
- Hub board and morning report count only `form=contact` as contact forms (handoff forms were counted twice).
- `GET /api/forms?status=open` = new + in_progress. The app's segments are Open / Mijn / Niet toegewezen,
  all limited to open items so the list matches the counts; the list reloads when the screen gets focus.
- Unique index on `contact_submissions.conversation_id`; the handoff form uses `updateOrCreate` and survives
  a race.
- Web: status filters are pressed buttons, the detail panel stays when the list empties, the page number is
  clamped to the last page. App: linked actions in Dutch.
