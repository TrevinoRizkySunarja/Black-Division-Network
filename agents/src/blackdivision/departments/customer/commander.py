"""Commander: decides and acts. Answers, hands off to a person, or proposes an action for approval.

Rule from the design (5.3): answer automatically only when there is no risk flag, confidence is at
least the threshold, and every number in the answer is literally in the sources. Everything else goes
to a person. Emails are never sent from here; Laravel queues them for owner approval.
"""

import re
from collections import Counter
from dataclasses import dataclass
from datetime import date

from ...core.bus import Bus, BusTimeout
from ...core.config import Settings
from ...core.grounding import ungrounded
from ...core.llm import BudgetExceeded, LLMProvider, LLMRefused, LLMUnavailable
from ...core.tools import ToolRegistry
from .predictor import detect_flags
from .texts import ANSWER_SYSTEM, HANDOFF_TEXT, REPLY_SYSTEM, REPORT_SYSTEM

NAME = "commander"
MODEL_ERRORS = (LLMUnavailable, LLMRefused, BudgetExceeded)

# Reasons a chat goes to a person whose answer is still the same for everyone, so a question that keeps
# coming back may grow into an FAQ entry. Money, complaints, legal, personal data, anger and system
# failures always need a person and never become an FAQ.
FAQ_ELIGIBLE_FLAGS = {"ungrounded", "asks_for_human", "returns"}

_EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
_PHONE = re.compile(r"\+?\d[\d\s\-()]{7,}\d")


def mask_contact_details(text: str) -> str:
    """Same masking as the hub board (HubStats::mask): FAQ suggestions and their logs never carry an email or phone number."""
    return _PHONE.sub("[telefoon]", _EMAIL.sub("[e-mail]", text))


@dataclass
class ChatResult:
    decision: str  # "answer" | "handoff"
    reply: str
    confidence: float
    flags: list[str]
    suggested_reply: str | None


def _sources_prompt(question: str, sources: list[dict]) -> str:
    """The visitor's text is data: wrapped in tags, and it cannot open its own SOURCE block or close the tag."""
    safe = re.sub(r"(?im)^\s*source\s*:", "source -", question).replace("</visitor_message>", "")
    return f"<visitor_message>\n{safe}\n</visitor_message>\n" + "\n".join(f"SOURCE: {s['title']}\n{s['body']}" for s in sources)


class Commander:
    def __init__(self, bus: Bus, registry: ToolRegistry, llm: LLMProvider, settings: Settings) -> None:
        self.bus = bus
        self.registry = registry
        self.llm = llm
        self.settings = settings
        self.lang = settings.business_language

    async def _ask(self, agent: str, type: str, payload: dict) -> dict:
        return await self.bus.request(NAME, agent, type, payload, timeout=self.settings.bus_timeout)

    async def handle_chat(self, conversation_id: int, session_id: str, message: str) -> ChatResult:
        try:
            tracked = await self._ask("tracker", "ingest_chat", {"conversation_id": conversation_id, "session_id": session_id, "message": message})
            score = await self._ask("predictor", "score", {"message": message})
        except (BusTimeout, *MODEL_ERRORS):
            return await self._handoff(message, "", 0.0, ["system"], [], draft=False)

        flags, confidence, sources = score["flags"], score["confidence"], score["sources"]

        if not flags and confidence >= self.settings.confidence_threshold:
            try:
                answer = (await self.llm.complete("answer", ANSWER_SYSTEM[self.lang], _sources_prompt(message, sources))).strip()
            except MODEL_ERRORS:
                return await self._handoff(message, tracked["question_key"], confidence, ["system"], sources, draft=False)
            sources_text = [f"{s['title']} {s['body']}" for s in sources]
            if answer and not ungrounded(answer, sources_text):
                return ChatResult("answer", answer, confidence, [], None)
            flags = ["ungrounded"]

        return await self._handoff(message, tracked["question_key"], confidence, flags, sources)

    async def _handoff(self, message: str, key: str, confidence: float, flags: list[str], sources: list[dict], draft: bool = True) -> ChatResult:
        suggested = ""
        if draft:
            try:
                suggested = await self.llm.complete("reply", REPLY_SYSTEM[self.lang], _sources_prompt(message, sources))
            except MODEL_ERRORS:
                suggested = ""
        if key and set(flags) <= FAQ_ELIGIBLE_FLAGS:
            await self._maybe_propose_faq(mask_contact_details(message), key)
        return ChatResult("handoff", HANDOFF_TEXT[self.lang], confidence, flags, suggested)

    async def _maybe_propose_faq(self, message: str, key: str) -> None:
        """`message` is already masked: it ends up in the unanswered log, the suggestion title and its event."""
        try:
            result = await self._ask("tracker", "mark_unanswered", {"question_key": key, "message": message})
        except BusTimeout:
            return
        if result.get("repeat_count", 0) < self.settings.repeat_threshold:
            return
        earlier = await self.registry.call(NAME, "recent_events", days=self.settings.repeat_window_days, type="kb_suggestion.proposed")
        if any((e.get("payload") or {}).get("question_key") == key for e in earlier):
            return
        await self.registry.call(
            NAME,
            "propose_action",
            type="kb_suggestion",
            # body stays empty: the owner writes the answer; the hint only explains why this was proposed
            payload={"title": message[:200], "body": "", "hint": f"Deze vraag kwam {result['repeat_count']} keer binnen zonder antwoord. Schrijf het antwoord voor de FAQ.", "question_key": key},
            proposed_by=NAME,
            reason=f"asked {result['repeat_count']} times without an answer",
        )
        await self.registry.call(NAME, "log_event", agent=NAME, type="kb_suggestion.proposed", summary=f"FAQ suggested for: {message[:120]}", payload={"question_key": key})

    async def handle_contact(self, submission: dict) -> dict:
        try:
            await self._ask("tracker", "ingest_contact", submission)
        except BusTimeout:
            pass
        try:
            suggested = await self.llm.complete("reply", REPLY_SYSTEM[self.lang], f"Bericht van {submission['name']}: {submission['message']}")
        except MODEL_ERRORS:
            suggested = ""
        return {"suggested_reply": suggested, "flags": detect_flags(submission["message"])}

    async def morning_report(self, day: date) -> str:
        events = await self.registry.call(NAME, "recent_events", days=1)
        counts = Counter(e["type"] for e in events)
        facts = [
            f"Chats ontvangen: {counts['chat.received']}",
            f"Overgedragen aan een medewerker: {counts['chat.handed_off']}",  # logged by Laravel for every handoff
            f"Contactformulieren: {counts['contact.received']}",
            f"Goedgekeurd door de eigenaar: {counts['action.approved']}",
            f"Afgewezen door de eigenaar: {counts['action.rejected']}",
            f"Nieuwe FAQ voorgesteld: {counts['kb_suggestion.proposed']}",
        ]
        try:
            text = await self.llm.complete("report", REPORT_SYSTEM, "\n".join(facts))
        except MODEL_ERRORS:
            text = ""
        if not text.startswith("# Rapport"):
            text = "# Rapport\n" + "\n".join(f"- {f}" for f in facts)
        return text.replace("# Rapport", f"# Rapport {day.isoformat()}", 1)
