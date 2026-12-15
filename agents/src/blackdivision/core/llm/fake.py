"""Deterministic, offline stand-in for a real model: used by every test and the free demo."""

import re

from .base import Task

FAKE_REPLY = {
    "nl": "Hoi, dank je voor je bericht. We hebben je vraag bekeken en komen zo snel mogelijk bij je terug met een antwoord.",
    "en": "Hi, thanks for your message. We have looked at your question and will get back to you with an answer as soon as possible.",
}


class FakeProvider:
    def __init__(self, language: str = "nl") -> None:
        self.language = language

    async def complete(self, task: Task, system: str, user: str) -> str:
        if task == "check":
            return "1.0"
        if task == "reply":
            return FAKE_REPLY.get(self.language, FAKE_REPLY["en"])
        if task == "report":
            return "# Rapport\n" + "\n".join(f"- {line.strip()}" for line in user.splitlines() if line.strip())
        # answer: first sentence of the first source block
        blocks = user.split("SOURCE:")
        if len(blocks) < 2:
            return ""
        body = blocks[1].split("\n", 1)[1] if "\n" in blocks[1] else blocks[1]
        match = re.match(r"\s*(.+?[.!?])(\s|$)", body, re.S)
        return (match.group(1) if match else body).strip()
