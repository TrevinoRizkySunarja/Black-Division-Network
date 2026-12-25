"""The six rules as pure functions of closed candles. A Plan says, per candle, what the rule wants after that close;
the simulator acts on the next open. Value i of every list depends on candles 0..i only (proven in the tests).
"""

import math
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field

from ..indicators import atr, bollinger, ema, rsi, sma
from ..models import Candle

Params = dict[str, float]


@dataclass(frozen=True)
class Plan:
    enter: list[int]  # +1 open a long, -1 open a short, 0 nothing
    leave_long: list[bool]
    leave_short: list[bool]
    stop: list[float] | None = None  # distance from the entry, for rules that work with a stop and a target
    target: list[float] | None = None


@dataclass(frozen=True)
class Strategy:
    key: str
    name: str
    rule: str  # one Dutch sentence
    plan: Callable[[list[Candle], Params], Plan]
    grid: list[Params] = field(default_factory=list)


def _by_state(state: list[int]) -> Plan:
    """A rule that is always long, short or flat: enter in that direction, leave as soon as it changes."""
    return Plan(state, [s != 1 for s in state], [s != -1 for s in state])


def ema_trend(candles: list[Candle], p: Params) -> Plan:
    closes = [c.close for c in candles]
    fast, slow = ema(closes, int(p["fast"])), ema(closes, int(p["slow"]))
    return _by_state([(f > s) - (f < s) for f, s in zip(fast, slow, strict=True)])  # nan compares False: flat


def momentum(candles: list[Candle], p: Params) -> Plan:
    n = int(p["lookback"])
    closes = [c.close for c in candles]
    return _by_state([0 if i < n else (c > closes[i - n]) - (c < closes[i - n]) for i, c in enumerate(closes)])


def _previous_extreme(values: list[float], n: int, sign: int) -> list[float]:
    """Highest (sign 1) or lowest (sign -1) of the n values before each one; nan until there are n."""
    out, queue = [math.nan] * len(values), deque()
    for i, v in enumerate(values):
        if i >= n:
            while queue[0] < i - n:
                queue.popleft()
            out[i] = values[queue[0]]
        while queue and sign * values[queue[-1]] <= sign * v:
            queue.pop()
        queue.append(i)
    return out


def donchian(candles: list[Candle], p: Params) -> Plan:
    highs, lows = [c.high for c in candles], [c.low for c in candles]
    top, bottom = _previous_extreme(highs, int(p["entry"]), 1), _previous_extreme(lows, int(p["entry"]), -1)
    exit_top, exit_bottom = _previous_extreme(highs, int(p["exit"]), 1), _previous_extreme(lows, int(p["exit"]), -1)
    closes = [c.close for c in candles]
    return Plan([(c > t) - (c < b) for c, t, b in zip(closes, top, bottom, strict=True)],
                [c < b for c, b in zip(closes, exit_bottom, strict=True)],
                [c > t for c, t in zip(closes, exit_top, strict=True)])


def rsi_pullback(candles: list[Candle], p: Params) -> Plan:
    closes = [c.close for c in candles]
    strength, trend, low = rsi(closes, int(p["rsi"])), sma(closes, int(p["trend"])), p["low"]
    rows = list(zip(closes, strength, trend, strict=True))
    return Plan([(c > t and r < low) - (c < t and r > 100 - low) for c, r, t in rows],
                [c < t or r > 60 for c, r, t in rows], [c > t or r < 40 for c, r, t in rows])


def bollinger_reversion(candles: list[Candle], p: Params) -> Plan:
    closes = [c.close for c in candles]
    bands = bollinger(closes, int(p["period"]), p["width"])
    rows = list(zip(closes, bands, strict=True))
    return Plan([(c < low) - (c > high) for c, (low, _, high) in rows], [c >= mid for c, (_, mid, _) in rows],
                [c <= mid for c, (_, mid, _) in rows])


def desk_entry(candles: list[Candle], p: Params) -> Plan:
    """The desk's Entry agent (entry.py) with its own stop and target. Its limits are fixed: nothing is chosen."""
    closes = [c.close for c in candles]
    fast, slow, strength = ema(closes, int(p["fast"])), ema(closes, int(p["slow"])), rsi(closes, 14)
    distance = [p["stop_atr"] * a for a in atr(candles, 14)]
    enter = [0] * len(candles)
    for i in range(1, len(candles)):
        if not distance[i] > 0:
            continue
        if fast[i - 1] <= slow[i - 1] and fast[i] > slow[i] and 50 <= strength[i] <= 70:
            enter[i] = 1
        elif fast[i - 1] >= slow[i - 1] and fast[i] < slow[i] and 30 <= strength[i] <= 50:
            enter[i] = -1
    never = [False] * len(candles)
    return Plan(enter, never, never, stop=distance, target=[p["target_r"] * d for d in distance])


STRATEGIES: dict[str, Strategy] = {s.key: s for s in (
    Strategy("ema_trend", "EMA-trend", "Koopt als het snelle gemiddelde boven het trage staat en stapt uit als het eronder zakt.",
             ema_trend, [{"fast": f, "slow": s} for f in (5, 10, 20) for s in (30, 50, 100)]),
    Strategy("donchian", "Donchian-uitbraak", "Koopt boven de hoogste koers van de laatste candles en stapt uit onder de laagste.",
             donchian, [{"entry": n, "exit": m} for n in (10, 20, 40) for m in (5, 10, 20) if m <= n]),
    Strategy("momentum", "Momentum", "Koopt als de koers hoger staat dan een vast aantal candles geleden en stapt anders uit.",
             momentum, [{"lookback": n} for n in (3, 5, 10, 20, 40, 80)]),
    Strategy("rsi_pullback", "RSI-terugval", "Koopt een korte terugval (lage RSI) in een stijgende trend en stapt uit bij herstel of een gebroken trend.",
             rsi_pullback, [{"rsi": n, "low": low, "trend": t} for n in (3, 7) for low in (20, 30, 40) for t in (50, 100)]),
    Strategy("bollinger", "Bollinger-terugkeer", "Koopt onder de onderste Bollinger-band en stapt uit bij het gemiddelde.",
             bollinger_reversion, [{"period": n, "width": k} for n in (10, 20, 40) for k in (1.5, 2.0, 2.5)]),
    Strategy("desk_entry", "Entry-regel van de desk", "Koopt als EMA20 boven EMA50 kruist bij een RSI van 50 tot 70, met een stop op 1,5×ATR en een doel op +2R.",
             desk_entry, [{"fast": 20, "slow": 50, "stop_atr": 1.5, "target_r": 2.0}]),
)}
