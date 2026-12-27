"""Numbers and small sentences in Dutch, the same everywhere in the Pilot."""

from datetime import UTC, date, datetime

from ..desk_state import _local_date, nl


def pct(value: float, digits: int = 2) -> str:
    """0.0123 -> +1,23%. A minus stays a plain minus, so the check on numbers can read it."""
    shown = round(value * 100, digits)
    return f"{'+' if shown > 0 else ''}{nl(shown or 0.0, digits)}%"


def share(value: float, digits: int = 2) -> str:
    """The same without a plus: for risk and other amounts that have no direction."""
    return f"{nl(round(value * 100, digits) or 0.0, digits)}%"


def eur(value: float) -> str:
    return f"{nl(round(value, 2) or 0.0, 2)} euro"


def price(value: float) -> str:
    return nl(value, 0 if value >= 1000 else 2)


def times(count: int, word: str) -> str:
    return f"{count} {word}{'' if count == 1 else 's'}"


def local_day(ts: int) -> date:
    """The calendar day in Amsterdam."""
    return _local_date(datetime.fromtimestamp(ts, UTC))


def period(ts: int, every: str) -> str:
    """The day or the week a review is about."""
    day = local_day(ts)
    return day.isoformat() if every == "day" else "{}-W{:02d}".format(*day.isocalendar())
