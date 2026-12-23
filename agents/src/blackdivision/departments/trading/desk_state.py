"""What the agents see (DeskState) and what they may answer with (Proposal, Close, StopMove).

Also the trading day: it starts at midnight Europe/Amsterdam, across the DST switches. When the
machine has no tz database (Windows without the tzdata package) the EU rule is applied directly:
summer time from the last Sunday of March to the last Sunday of October, both at 01:00 UTC.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from .models import Position


@dataclass
class DeskState:
    equity: float
    cash: float
    day_start_equity: float
    positions: list[Position]
    news_loud: bool
    halted: bool
    enabled: dict[str, bool]
    marks: dict[str, float]
    last_candle_ts: dict[str, int]

    def mark(self, p: Position) -> float:
        return self.marks.get(p.pair, p.entry_price)


@dataclass(frozen=True)
class Proposal:
    agent: str
    pair: str
    side: str
    size: float
    stop: float
    target: float | None
    reason: str
    is_hedge: bool = False


@dataclass(frozen=True)
class Close:
    position_id: int
    agent: str
    reason: str
    at_stop: float | None  # the stop fill price; None means close at the quote (bid/ask)


@dataclass(frozen=True)
class StopMove:
    position_id: int
    new_stop: float
    reason: str


def nl(value: float, decimals: int = 2) -> str:
    """Dutch number format for reason texts: 90.123,45."""
    text = f"{value:,.{decimals}f}"
    return text.replace(",", "_").replace(".", ",").replace("_", ".")


# --- the trading day ---------------------------------------------------------------------------

def _amsterdam():
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo("Europe/Amsterdam")
    except Exception:  # ZoneInfoNotFoundError, or no tz database at all
        return None


AMSTERDAM = _amsterdam()


def _last_sunday(year: int, month: int) -> date:
    last = (date(year, month + 1, 1) if month < 12 else date(year + 1, 1, 1)) - timedelta(days=1)
    return last - timedelta(days=(last.weekday() + 1) % 7)


def _eu_offset(utc_moment: datetime) -> timedelta:
    """UTC offset of Europe/Amsterdam under the EU summer-time rule (in force since 1996)."""
    y = utc_moment.year
    start = datetime.combine(_last_sunday(y, 3), time(1), tzinfo=UTC)
    end = datetime.combine(_last_sunday(y, 10), time(1), tzinfo=UTC)
    return timedelta(hours=2) if start <= utc_moment < end else timedelta(hours=1)


def _local_midnight_to_utc(day: date) -> datetime:
    if AMSTERDAM is not None:
        return datetime.combine(day, time(0), tzinfo=AMSTERDAM).astimezone(UTC)
    naive = datetime.combine(day, time(0), tzinfo=UTC)
    for hours in (1, 2):  # midnight is never inside a switch, so exactly one offset fits
        candidate = naive - timedelta(hours=hours)
        if _eu_offset(candidate) == timedelta(hours=hours):
            return candidate
    raise AssertionError("no Amsterdam offset fits")  # pragma: no cover


def _local_date(now: datetime) -> date:
    now = now.astimezone(UTC)
    if AMSTERDAM is not None:
        return now.astimezone(AMSTERDAM).date()
    return (now + _eu_offset(now)).date()


def day_start(now: datetime) -> datetime:
    """Midnight Europe/Amsterdam of the trading day that contains `now`, in UTC."""
    return _local_midnight_to_utc(_local_date(now))


def next_day_start(now: datetime) -> datetime:
    return _local_midnight_to_utc(_local_date(now) + timedelta(days=1))


# --- exposure ---------------------------------------------------------------------------------

def pair_weight(pair: str, correlation: float) -> float:
    """BTC counts in full; ETH counts at its (fixed) correlation to BTC."""
    return 1.0 if pair == "BTC/EUR" else correlation


def net_exposure(state: DeskState, correlation: float, include_hedges: bool = True) -> float:
    """Signed, BTC-equivalent directional exposure as a fraction of equity (+ is net long)."""
    if state.equity <= 0:
        return 0.0
    total = 0.0
    for p in state.positions:
        if p.is_hedge and not include_hedges:
            continue
        sign = 1.0 if p.side == "long" else -1.0
        total += sign * pair_weight(p.pair, correlation) * p.size * state.mark(p)
    return total / state.equity


def gross_notional(state: DeskState) -> float:
    return sum(p.size * state.mark(p) for p in state.positions)
