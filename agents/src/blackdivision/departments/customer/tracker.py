"""Tracker: takes in every incoming event, logs it, and notices repeated unanswered questions."""

from ...core.bus import Bus, Message
from ...core.config import Settings
from ...core.text import question_key
from ...core.tools import ToolRegistry

NAME = "tracker"


class Tracker:
    def __init__(self, bus: Bus, registry: ToolRegistry, settings: Settings) -> None:
        self.registry = registry
        self.settings = settings
        bus.subscribe(NAME, self.handle)

    async def _log(self, type: str, summary: str, payload: dict) -> None:
        await self.registry.call(NAME, "log_event", agent=NAME, type=type, summary=summary, payload=payload)

    async def handle(self, msg: Message) -> dict:
        p = msg.payload
        if msg.type == "ingest_chat":
            await self._log("chat.received", f"Chat #{p['conversation_id']}: {p['message'][:120]}", {"conversation_id": p["conversation_id"]})
            return {"question_key": question_key(p["message"])}
        if msg.type == "mark_unanswered":
            await self._log("chat.unanswered", f"Not answered automatically: {p['message'][:120]}", {"question_key": p["question_key"]})
            events = await self.registry.call(NAME, "recent_events", days=self.settings.repeat_window_days, type="chat.unanswered")
            count = sum(1 for e in events if (e.get("payload") or {}).get("question_key") == p["question_key"])
            return {"repeat_count": count}
        if msg.type == "ingest_contact":
            await self._log("contact.received", f"Contact form from {p['name']}", {"submission_id": p["submission_id"]})
            return {}
        raise ValueError(f"tracker cannot handle {msg.type}")
