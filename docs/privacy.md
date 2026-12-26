# Privacy (AVG / GDPR)

Black Division processes personal data on behalf of the business that uses it. That business is the
controller; the Black Division eenmanszaak is the processor. Before a real client goes live, sign a
processing agreement (verwerkersovereenkomst) with them.

## What is collected

| Data | Where | Why | Basis |
|---|---|---|---|
| Chat messages | `conversations`, `chat_messages` | Answer the visitor's question | Request of the visitor (pre-contractual) |
| Name and email after a handoff | `conversations` | Send the owner's answer | Consent checkbox, time stored in `consent_at` |
| Contact form: name, email, message | `contact_submissions` | Answer the message | Consent checkbox, time stored in `consent_at` |
| Assignments for a team: brief, steps and result | `team_runs`, `team_steps` | Make a draft for the owner; a brief can name people | Task of the owner; leave out names where you can |
| Files, notes and links on a department board | `board_items`, files in `storage/app/private/board` | Work of the department; a file can hold personal data | Task of the owner; put no client files there without a reason |
| Handbook, site text and knowledge of a department | `departments`, `department_pages`, `knowledge_entries` | How the department works | Task of the owner; not meant for personal data |
| Who may enter which department | `department_access` | Access control | Contract |
| Agent activity | `agent_events` | Audit trail, morning report | Legitimate interest |
| Owner accounts | `users` | Sign in, roles | Contract |

## Retention

`php artisan blackdivision:prune` runs every night at 03:00. It deletes chats, contact messages and agent events
older than 90 days (`BD_RETENTION_DAYS`), and assignments (with their steps) 90 days after they ended. Items that
still wait for an approval stay. A deleted board item can be brought back for 30 days; after that the same command
removes it with its file. What is on a board and not deleted stays, and so do handbooks and site texts. Morning reports are kept; they give numbers per department and never the title or
text of an assignment.

## Who else sees it

- **Claude API (Anthropic)**, only with `LLM_PROVIDER=anthropic`: chat messages, assignments and knowledge-base
  text are sent to generate answers. The chat sends public entries only (FAQ, pricing, policy). A team assignment sends
  the same public entries plus everything in the knowledge of its own department, so put no contract with a client there. Files, notes,
  links and handbooks on a department are not sent. List Anthropic as a sub-processor in the processing agreement. With the default
  `fake` provider nothing leaves the server.
- **Hosting and email providers** you choose for production.

## Visitors' rights

Access and deletion requests go to the business. Right now the owner deletes a person's data by hand
(database or `php artisan tinker`). Look on the department boards too: the content of files is not searched. A delete button in the portal is planned for phase 2.

## Notices on the site

Black Division's own site tells visitors that a chatbot may answer, that emails are checked by a person, and that data
is deleted after 90 days. Copy that text into each client's privacy statement.
