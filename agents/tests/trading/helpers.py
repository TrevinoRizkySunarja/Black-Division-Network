"""Builders for fixture candles, positions and desk states. Everything is made up and deterministic."""

from datetime import UTC, datetime

from blackdivision.departments.trading.desk_state import DeskState
from blackdivision.departments.trading.indicators import ema
from blackdivision.departments.trading.models import Candle, Position

T0 = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)
BASE_TS = 1766400000  # multiple of 300


def candles_from_closes(closes: list[float], step: int = 300, start: int = BASE_TS, wick: float = 0.2) -> list[Candle]:
    out = []
    prev = closes[0]
    for i, c in enumerate(closes):
        out.append(Candle(start + i * step, prev, max(prev, c) + wick, min(prev, c) - wick, c, 1.0))
        prev = c
    return out


def cut_at_cross(closes: list[float], fast: int = 20, slow: int = 50, up: bool = True) -> list[float]:
    """The prefix of `closes` that ends on the first bar where EMA(fast) crosses EMA(slow)."""
    f, s = ema(closes, fast), ema(closes, slow)
    for i in range(slow, len(closes)):
        crossed = (f[i - 1] <= s[i - 1] and f[i] > s[i]) if up else (f[i - 1] >= s[i - 1] and f[i] < s[i])
        if crossed:
            return closes[: i + 1]
    raise AssertionError("fixture has no cross")


def pos(id: int = 1, pair: str = "BTC/EUR", side: str = "long", agent: str = "entry", size: float = 1.0,
        entry: float = 100.0, stop: float = 95.0, target: float | None = None, initial_stop: float | None = None,
        opened_at: datetime = T0) -> Position:
    return Position(id, pair, side, agent, size, entry, stop, target, 0.0, opened_at, initial_stop)


def state(positions: list[Position] | None = None, equity: float = 10000.0, day_start: float = 10000.0,
          marks: dict[str, float] | None = None, news_loud: bool = False, halted: bool = False,
          enabled: dict[str, bool] | None = None) -> DeskState:
    return DeskState(
        equity=equity,
        cash=equity,
        day_start_equity=day_start,
        positions=list(positions or []),
        news_loud=news_loud,
        halted=halted,
        enabled=enabled or {},
        marks=marks or {"BTC/EUR": 100.0, "ETH/EUR": 100.0},
        last_candle_ts={},
    )


def zigzag_v(drift_down: float = 0.1, drift_up: float = 0.2, amp: float = 0.6, n: int = 80) -> list[float]:
    """A choppy fall then a choppy rise: EMA20 crosses EMA50 upwards with RSI(14) near 57."""
    out, p = [], 100.0
    for i in range(n):
        p -= drift_down
        out.append(p + amp * (-1) ** i)
    for j in range(n):
        p += drift_up
        out.append(p + amp * (-1) ** j)
    return out


def expand_to_minutes(fives: list[Candle]) -> list[Candle]:
    """Five 1-minute candles per 5-minute candle; resampling them gives the 5-minute candle back."""
    out = []
    for c in fives:
        out.append(Candle(c.ts, c.open, c.high, c.low, c.close, 1.0))
        out.extend(Candle(c.ts + 60 * k, c.close, c.close, c.close, c.close, 1.0) for k in range(1, 5))
    return out


def flat_minutes(n: int, price: float, end_ts: int, half_range: float = 0.5) -> list[Candle]:
    start = end_ts - (n - 1) * 60
    return [Candle(start + 60 * i, price, price + half_range, price - half_range, price, 1.0) for i in range(n)]
