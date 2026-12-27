"""When a trading day starts, for rules that work per day: midnight UTC for crypto, the New York session for stock tokens.

New York summer time runs from the second Sunday of March to the first Sunday of November (rule since 2007). It is written
out here, because Windows has no time zone database of its own.
"""

from datetime import UTC, date, datetime, timedelta
from functools import lru_cache

DAY = 86400
US_OPEN, US_CLOSE = 9 * 60 + 30, 16 * 60  # minutes after midnight in New York


def _sunday(year: int, month: int, number: int) -> date:
    first = date(year, month, 1)
    return first + timedelta(days=(6 - first.weekday()) % 7 + 7 * (number - 1))


@lru_cache(maxsize=64)
def _summer(year: int) -> tuple[int, int]:
    start, end = _sunday(year, 3, 2), _sunday(year, 11, 1)
    return (int(datetime(start.year, start.month, start.day, 7, tzinfo=UTC).timestamp()),
            int(datetime(end.year, end.month, end.day, 6, tzinfo=UTC).timestamp()))


def new_york(ts: int) -> int:
    """New York wall-clock time as if it were UTC, in epoch seconds: enough to ask for the day and the minute."""
    begin, end = _summer(datetime.fromtimestamp(ts, UTC).year)
    return ts - (4 if begin <= ts < end else 5) * 3600


def session(ts: int, us: bool) -> tuple[int, int, int]:
    """(day number, minutes since the session opened, minutes in the session). Minutes below 0 are before the opening."""
    if not us:
        return ts // DAY, ts % DAY // 60, DAY // 60
    local = new_york(ts)
    return local // DAY, local % DAY // 60 - US_OPEN, US_CLOSE - US_OPEN


def is_weekend(day: int) -> bool:
    return (day + 3) % 7 >= 5  # 1 January 1970 was a Thursday
