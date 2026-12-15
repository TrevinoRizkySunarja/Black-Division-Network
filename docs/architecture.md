# Architecture

Laravel (`api/`) owns the database, authentication, roles and every endpoint a visitor or owner touches.
The agent service (`agents/`) holds the three agents of the customer department. They never store business
data: they read the knowledge base and history from Laravel and report back to it with a service token.
The exact endpoints are in [api-contract.md](api-contract.md).

## A chat message, step by step

```mermaid
sequenceDiagram
  participant V as Visitor (widget)
  participant L as Laravel
  participant C as Commander
  participant T as Tracker
  participant P as Predictor
  participant O as Owner (portal / app)

  V->>L: POST /api/chat
  L->>L: store message, check 30-message limit
  L->>C: POST /v1/chat
  C->>T: ingest_chat (bus)
  T-->>C: question key
  C->>P: score (bus)
  P-->>C: flags, confidence, sources
  alt no flags, confidence >= 0.7, answer grounded
    C-->>L: decision answer
    L-->>V: reply
  else anything else
    C->>T: mark_unanswered (3rd repeat in 7 days -> FAQ suggestion)
    C-->>L: decision handoff + draft reply
    L->>L: create chat_handoff action
    L-->>V: handoff text + form
    O->>L: approve (edited) reply
    L-->>V: reply in chat (polling) and by email
  end
```

If the agent service is down or slow (20 s), Laravel hands off by itself, so a visitor never sees an error.

## Agents and tools

| Agent | Job | Tools it may use |
|---|---|---|
| Tracker | Logs every incoming chat and form, counts repeated unanswered questions | `log_event`, `recent_events`, `get_conversation` |
| Predictor | Scores a message: risk flags, intent, urgency, sentiment, confidence from the knowledge base | `kb_search` |
| Commander | Decides: answer, hand off, or propose an FAQ entry; writes the morning report | all five |

Agents talk over an in-process message bus. Every bus message is also written to Laravel's activity log, so
the owner can watch the agents work. Code lives in `agents/src/blackdivision/core` (shared) and
`agents/src/blackdivision/departments/customer` (this department). New departments get their own folder
and their own tool grants.

## When the bot answers by itself

1. No risk flag (refund, complaint, personal data, legal, angry, asks for a human).
2. Confidence at least 0.7: the share of the question's words found in the best knowledge-base entries,
   capped by the model's own check.
3. Every number, time and percentage in the answer appears in the sources (`core/grounding.py`).

Otherwise the chat goes to a person with a drafted reply.
