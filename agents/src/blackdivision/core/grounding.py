"""Grounding check: an answer may only contain numbers that appear in its sources.

This is what makes "the bot never invents prices, deadlines or percentages" testable.
Dutch formats are normalised: "€ 45,-", "45,00" and "45 euro" are all the amount "€45";
"1.250" is one thousand two hundred fifty; "7:00" equals "07:00". Money must be grounded by
money ("45 minuten" does not ground "€ 45"); a plain number may be grounded by either.
"""

import re

_NUM = r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?"
_TIME = re.compile(r"\b(\d{1,2}):(\d{2})\b")
_PERCENT = re.compile(rf"({_NUM})\s?%")
_MONEY_BEFORE = re.compile(rf"€\s?({_NUM})(?:[.,]-)?")
_MONEY_AFTER = re.compile(rf"({_NUM})(?:[.,]-)?\s?(?:euro|eur)\b", re.IGNORECASE)
_PLAIN = re.compile(rf"(?<![\w.,])({_NUM})(?![\w])")


def _normalise(number: str) -> str:
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?", number):
        number = number.replace(".", "")
    value = number.replace(",", ".")
    if "." in value:
        value = value.rstrip("0").rstrip(".")
    return value or "0"


def _facts_in_order(text: str) -> list[str]:
    found: list[tuple[int, str]] = []
    rest = text

    def take(pattern: re.Pattern, render) -> None:
        nonlocal rest
        for match in pattern.finditer(rest):
            found.append((match.start(), render(match)))
        rest = pattern.sub(lambda m: " " * len(m.group(0)), rest)

    take(_TIME, lambda m: f"{int(m.group(1)):02d}:{m.group(2)}")
    take(_PERCENT, lambda m: _normalise(m.group(1)) + "%")
    take(_MONEY_BEFORE, lambda m: "€" + _normalise(m.group(1)))
    take(_MONEY_AFTER, lambda m: "€" + _normalise(m.group(1)))
    take(_PLAIN, lambda m: _normalise(m.group(1)))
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
        ok = fact in allowed or (not fact.startswith("€") and f"€{fact}" in allowed)
        if not ok and fact not in missing:
            missing.append(fact)
    return missing
