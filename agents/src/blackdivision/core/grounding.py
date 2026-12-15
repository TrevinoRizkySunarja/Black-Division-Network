"""Grounding check: an answer may only contain numbers that appear in its sources.

This is what makes "the bot never invents prices, deadlines or percentages" testable.
Dutch formats are normalised: "€ 45,-", "45,00" and "45 euro" are all the fact "45".
"""

import re

_TIME = re.compile(r"\b(\d{1,2}:\d{2})\b")
_PERCENT = re.compile(r"(\d+(?:[.,]\d+)?)\s?%")
_NUMBER = re.compile(r"€?\s?(\d+(?:[.,]\d+)?)(?:[.,]-)?")


def _normalise(number: str) -> str:
    value = number.replace(",", ".")
    if "." in value:
        value = value.rstrip("0").rstrip(".")
    return value or "0"


def _facts_in_order(text: str) -> list[str]:
    found: list[tuple[int, str]] = []
    rest = text
    for match in _TIME.finditer(text):
        found.append((match.start(), match.group(1)))
    rest = _TIME.sub(lambda m: " " * len(m.group(0)), rest)
    for match in _PERCENT.finditer(rest):
        found.append((match.start(), _normalise(match.group(1)) + "%"))
    rest = _PERCENT.sub(lambda m: " " * len(m.group(0)), rest)
    for match in _NUMBER.finditer(rest):
        found.append((match.start(), _normalise(match.group(1))))
    return [fact for _, fact in sorted(found)]


def extract_facts(text: str) -> set[str]:
    return set(_facts_in_order(text))


def ungrounded(answer: str, sources: list[str]) -> list[str]:
    """Facts in the answer that no source contains, in the order they appear."""
    allowed: set[str] = set()
    for source in sources:
        allowed |= extract_facts(source)
    missing: list[str] = []
    for fact in _facts_in_order(answer):
        if fact not in allowed and fact not in missing:
            missing.append(fact)
    return missing
