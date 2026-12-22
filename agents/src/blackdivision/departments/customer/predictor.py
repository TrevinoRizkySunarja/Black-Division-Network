"""Predictor: scores each customer message (intent, urgency, sentiment, risk flags, confidence)."""

import re

from ...core.bus import Bus, Message
from ...core.config import Settings
from ...core.llm import LLMProvider
from ...core.text import strip_accents, tokenize
from ...core.tools import ToolRegistry
from .texts import CHECK_SYSTEM

NAME = "predictor"

FLAG_WORDS: dict[str, list[str]] = {
    "refund": ["geld terug", "terugbetal", "terugstort", "restitutie", "refund", "money back"],
    # Sending something back still goes to a person, but unlike money it has one answer for everyone (FAQ-able).
    "returns": ["retourneren"],
    "complaint": ["klacht", "ontevreden", "teleurgesteld", "slecht geholpen", "complaint", "disappointed"],
    "personal_data": ["bsn", "burgerservicenummer", "iban", "rekeningnummer", "wachtwoord", "password", "creditcard", "paspoort", "passport"],
    "legal": ["advocaat", "rechtszaak", "juridisch", "aansprakelijk", "rechter", "lawyer", "lawsuit", "legal action", "sue you"],
    "angry": ["belachelijk", "schandalig", "waardeloos", "boos", "kwaad", "ridiculous", "terrible", "unacceptable", "!!!"],
    "asks_for_human": ["medewerker", "een mens", "echt persoon", "iemand spreken", "bellen", "human", "real person", "speak to someone"],
}
URGENT_WORDS = ["dringend", "spoed", "urgent", "asap", "vandaag nog", "nu meteen", "direct"]


def _contains(text: str, phrase: str) -> bool:
    if not phrase[0].isalnum():
        return phrase in text
    return re.search(rf"(?<![a-z0-9]){re.escape(phrase)}", text) is not None


def detect_flags(text: str) -> list[str]:
    plain = strip_accents(text.lower())
    return [flag for flag, words in FLAG_WORDS.items() if any(_contains(plain, w) for w in words)]


def coverage(question_tokens: list[str], source_tokens: list[str]) -> float:
    """Share of the question's content words found in the sources (prefix match for word forms)."""
    if not question_tokens:
        return 0.0
    sources = set(source_tokens)

    def found(q: str) -> bool:
        return q in sources or any(len(q) >= 4 and (s.startswith(q) or q.startswith(s)) and len(s) >= 4 for s in sources)

    return sum(1 for q in set(question_tokens) if found(q)) / len(set(question_tokens))


class Predictor:
    def __init__(self, bus: Bus, registry: ToolRegistry, llm: LLMProvider, settings: Settings) -> None:
        self.registry = registry
        self.llm = llm
        self.settings = settings
        bus.subscribe(NAME, self.handle)

    async def handle(self, msg: Message) -> dict:
        if msg.type != "score":
            raise ValueError(f"predictor cannot handle {msg.type}")
        return await self.score(msg.payload["message"])

    async def score(self, message: str) -> dict:
        hits = [h for h in await self.registry.call(NAME, "kb_search", query=message, k=3) if h.score >= self.settings.kb_min_score]
        flags = detect_flags(message)
        plain = strip_accents(message.lower())
        confidence = 0.0
        if hits:
            source_tokens = [t for h in hits for t in tokenize(f"{h.entry.title} {h.entry.body}")]
            confidence = coverage(tokenize(message), source_tokens)
            if self.settings.predictor_llm_check and confidence > 0:
                prompt = f"Question: {message}\n" + "\n".join(f"SOURCE: {h.entry.title}\n{h.entry.body}" for h in hits)
                raw = await self.llm.complete("check", CHECK_SYSTEM, prompt)
                try:
                    confidence = min(confidence, max(0.0, min(1.0, float(raw.strip().split()[0]))))
                except (ValueError, IndexError):
                    confidence = min(confidence, 0.5)
        return {
            "intent": hits[0].entry.category if hits else "unknown",
            "urgency": "high" if any(_contains(plain, w) for w in URGENT_WORDS) else "low",
            "sentiment": "negative" if {"angry", "complaint"} & set(flags) else "neutral",
            "flags": flags,
            "confidence": round(confidence, 3),
            "sources": [{"id": h.entry.id, "title": h.entry.title, "body": h.entry.body} for h in hits],
        }
