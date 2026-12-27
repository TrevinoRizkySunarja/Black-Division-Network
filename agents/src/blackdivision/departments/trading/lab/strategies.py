"""The rules as pure functions of closed candles. A Plan says, per candle, what the rule wants after that close;
the simulator acts on the next open. Value i of every list depends on candles 0..i only (proven in the tests).
"""

import math
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field, replace

from ..feed import STOCK_TOKENS
from ..indicators import atr, bollinger, ema, rsi, sma
from ..models import Candle
from ..sessions import is_weekend, session

Params = dict[str, float]

# What the parameters are called, for every rule and every text.
PARAMETERS = {
    "fast": "snel gemiddelde", "slow": "traag gemiddelde", "signal": "signaallijn", "entry": "candles voor de instap", "exit": "candles voor de uitstap",
    "lookback": "candles terugkijken", "rsi": "RSI-periode", "low": "ondergrens van de RSI", "trend": "trendgemiddelde", "period": "periode",
    "width": "breedte", "stop_atr": "stop (× ATR)", "target_r": "doel (× risico)", "until": "uren na de opening", "after": "candles wachten",
}


def described(params: Params) -> str:
    """snel gemiddelde 20, traag gemiddelde 50"""
    return ", ".join(f"{PARAMETERS[k]} {f'{v:g}'.replace('.', ',')}" for k, v in params.items() if k in PARAMETERS)


@dataclass(frozen=True)
class Plan:
    enter: list[int]  # +1 open a long, -1 open a short, 0 nothing
    leave_long: list[bool]
    leave_short: list[bool]
    stop: list[float] | None = None  # distance from the entry, for rules that work with a stop and a target
    target: list[float] | None = None
    fresh: bool = False  # after a stop: wait until the signal has been gone before entering again


@dataclass(frozen=True)
class Strategy:
    key: str
    name: str
    rule: str  # one Dutch sentence
    plan: Callable[[list[Candle], Params], Plan]
    grid: list[Params] = field(default_factory=list)
    timeframes: tuple[str, ...] | None = None  # None: every timeframe
    per_session: bool = False  # follows the New York session on stock tokens

    def sets(self, pair: str, timeframe: str) -> list[Params]:
        """The parameter sets that are tried on this market; none when the rule makes no sense on this timeframe."""
        if self.timeframes and timeframe not in self.timeframes:
            return []
        return [{**p, "us": 1} for p in self.grid] if self.per_session and pair in STOCK_TOKENS else self.grid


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


def _gate(enter: list[int], stop: list[float]) -> list[int]:
    """No entry while the distance to the stop is unknown or zero."""
    return [e if d > 0 else 0 for e, d in zip(enter, stop, strict=True)]


def with_stop(plan: Plan, candles: list[Candle], factor: float = 2.0) -> Plan:
    """The same plan with a stop at `factor` x ATR, for a rule that has none of its own. Such a rule keeps saying "long" after
    the stop, so it has to change its mind first; otherwise it would buy back at the next open, again and again."""
    if plan.stop is not None:
        return plan
    distance = [factor * a for a in atr(candles, 14)]
    return replace(plan, enter=_gate(plan.enter, distance), stop=distance, fresh=True)


def macd_lines(closes: list[float], fast: int, slow: int, signal: int) -> tuple[list[float], list[float]]:
    line = [f - s for f, s in zip(ema(closes, fast), ema(closes, slow), strict=True)]
    known = max(fast, slow) - 1  # the slow average exists from here on
    return line, ([math.nan] * min(known, len(line)) + ema(line[known:], signal))


def macd(candles: list[Candle], p: Params) -> Plan:
    line, mean = macd_lines([c.close for c in candles], int(p["fast"]), int(p["slow"]), int(p["signal"]))
    side = [(a > b) - (a < b) for a, b in zip(line, mean, strict=True)]
    enter, last = [], 0  # only on the cross itself
    for now in side:
        enter.append(now if now and last == -now else 0)
        last = now or last  # lines that touch have not crossed yet
    return Plan(enter, [s != 1 for s in side], [s != -1 for s in side])


def supertrend_lines(candles: list[Candle], period: int, width: float) -> tuple[list[int], list[float]]:
    """(side, the line under a rise or above a fall). The line only moves towards the price until the price closes through it."""
    side, line = [0] * len(candles), [math.nan] * len(candles)
    top = bottom = math.nan
    for i, (c, a) in enumerate(zip(candles, atr(candles, period), strict=True)):
        if not a > 0:
            continue
        middle, before = (c.high + c.low) / 2, candles[i - 1].close if i else c.close
        raw_top, raw_bottom = middle + width * a, middle - width * a
        old_top, old_bottom, was = top, bottom, side[i - 1] if i else 0
        top = raw_top if not before <= old_top or raw_top < old_top else old_top  # nan compares False: the first band is new
        bottom = raw_bottom if not before >= old_bottom or raw_bottom > old_bottom else old_bottom
        if was == 0:
            side[i] = 1 if c.close >= middle else -1
        elif was < 0:
            side[i] = 1 if c.close > top else -1
        else:
            side[i] = -1 if c.close < bottom else 1
        line[i] = bottom if side[i] > 0 else top
    return side, line


def supertrend(candles: list[Candle], p: Params) -> Plan:
    return _by_state(supertrend_lines(candles, int(p["period"]), p["width"])[0])


def keltner(candles: list[Candle], p: Params) -> Plan:
    closes = [c.close for c in candles]
    rows = list(zip(closes, ema(closes, int(p["period"])), atr(candles, int(p["period"])), strict=True))
    return Plan([(c > m + p["width"] * a) - (c < m - p["width"] * a) for c, m, a in rows],
                [c < m for c, m, _ in rows], [c > m for c, m, _ in rows])


def _width(candles: list[Candle]) -> int:
    """Seconds per candle: the smallest step in the first few, so one missing candle does not matter."""
    return min((b.ts - a.ts for a, b in zip(candles[:20], candles[1:20])), default=3600)


def opening_range(candles: list[Candle], p: Params) -> Plan:
    """The high and low of the first hour. The first close outside them, in the same session, is the signal. The stop sits
    on the other side of the range, and the position is closed when the session ends."""
    n, us, width = len(candles), bool(p.get("us")), _width(candles)
    enter, last, stop = [0] * n, [False] * n, [math.nan] * n
    day, top, bottom, done, whole = None, math.nan, math.nan, set(), False
    for i, c in enumerate(candles):
        today, minute, length = session(c.ts, us)
        if today != day:
            day, top, bottom, done, whole = today, math.nan, math.nan, set(), False
        until = minute + width // 60  # when this candle closed
        last[i] = until >= length or until <= 0 or (us and is_weekend(today))  # outside the session nothing stays open
        if us and is_weekend(today):
            continue
        if until > 0 and minute < 60:  # it holds a part of the first hour
            whole = whole or minute <= 0  # the range counts only when its first candle is there
            top, bottom = max(c.high, top) if top == top else c.high, min(c.low, bottom) if bottom == bottom else c.low
        elif whole and 60 <= minute and until <= p["until"] * 60 and until < length:
            sign = (c.close > top) - (c.close < bottom)
            if sign and sign not in done:
                done.add(sign)
                enter[i], stop[i] = sign, c.close - bottom if sign > 0 else top - c.close
    return Plan(_gate(enter, stop), last, last, stop=stop, target=[p["target_r"] * d for d in stop])


def vwap_lines(candles: list[Candle]) -> list[tuple[float, float, int]]:
    """(volume-weighted average price since midnight UTC, its spread, candles so far today)."""
    out, day, volume, first, second, count = [], None, 0.0, 0.0, 0.0, 0
    for c in candles:
        if c.ts // 86400 != day:
            day, volume, first, second, count = c.ts // 86400, 0.0, 0.0, 0.0, 0
        price = (c.high + c.low + c.close) / 3
        volume, first, second, count = volume + c.volume, first + c.volume * price, second + c.volume * price * price, count + 1
        if volume <= 0:
            out.append((math.nan, math.nan, count))
            continue
        mean = first / volume
        out.append((mean, math.sqrt(max(second / volume - mean * mean, 0.0)), count))
    return out


def vwap_reversion(candles: list[Candle], p: Params) -> Plan:
    width, enter, up, down = _width(candles), [], [], []
    for c, (mean, spread, count) in zip(candles, vwap_lines(candles), strict=True):
        over = (c.ts + width) % 86400 == 0  # the day is done, and tomorrow has its own average
        ready = spread > 0 and count > p["after"] and not over
        enter.append((c.close < mean - p["width"] * spread) - (c.close > mean + p["width"] * spread) if ready else 0)
        up.append(over or c.close >= mean)
        down.append(over or c.close <= mean)
    return Plan(enter, up, down)


INSIDE_WAIT = 3  # candles after the inside bar in which the breakout must come


def inside_bar(candles: list[Candle], p: Params) -> Plan:
    n, trend = len(candles), sma([c.close for c in candles], int(p["trend"]))
    enter, stop, mother, age = [0] * n, [math.nan] * n, None, 0
    for i in range(1, n):
        c, before = candles[i], candles[i - 1]
        if mother is not None:
            age += 1
            sign = (c.close > mother.high) - (c.close < mother.low)
            if sign and (c.close - trend[i]) * sign > 0:
                enter[i], stop[i] = sign, c.close - mother.low if sign > 0 else mother.high - c.close
            if sign or age >= INSIDE_WAIT:
                mother = None
        if c.high <= before.high and c.low >= before.low and before.high - before.low > c.high - c.low:
            if mother is None:  # a second inside bar still belongs to the same mother
                mother = before
            age = 0
    never = [False] * n
    return Plan(_gate(enter, stop), never, never, stop=stop, target=[p["target_r"] * d for d in stop])


def engulfing_trend(candles: list[Candle], p: Params) -> Plan:
    n, trend = len(candles), sma([c.close for c in candles], int(p["trend"]))
    enter, stop = [0] * n, [math.nan] * n
    for i in range(1, n):
        c, before = candles[i], candles[i - 1]
        body, old = c.close - c.open, before.close - before.open
        if body * old >= 0 or abs(body) <= abs(old):
            continue
        if body > 0 and c.open <= before.close and c.close >= before.open and c.close > trend[i]:
            enter[i], stop[i] = 1, c.close - min(c.low, before.low)
        elif body < 0 and c.open >= before.close and c.close <= before.open and c.close < trend[i]:
            enter[i], stop[i] = -1, max(c.high, before.high) - c.close
    never = [False] * n
    return Plan(_gate(enter, stop), never, never, stop=stop, target=[p["target_r"] * d for d in stop])


def turtle(candles: list[Candle], p: Params) -> Plan:
    plan, distance = donchian(candles, p), [p["stop_atr"] * a for a in atr(candles, 20)]
    return replace(plan, enter=_gate(plan.enter, distance), stop=distance)


INTRADAY = ("15m", "1h")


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
    Strategy("macd", "MACD-kruising", "Koopt als de MACD-lijn boven zijn signaallijn kruist en stapt uit als hij er weer onder zakt.",
             macd, [{"fast": f, "slow": s, "signal": n} for f in (8, 12) for s in (21, 26) for n in (5, 9)]),
    Strategy("supertrend", "Supertrend", "Koopt als de koers boven een lijn op een paar keer ATR sluit en stapt uit als hij erdoorheen zakt.",
             supertrend, [{"period": n, "width": k} for n in (7, 10, 14) for k in (2.0, 3.0, 4.0)]),
    Strategy("keltner", "Keltner-uitbraak", "Koopt als de koers boven het gemiddelde plus een paar keer ATR sluit en stapt uit onder het gemiddelde.",
             keltner, [{"period": n, "width": k} for n in (10, 20, 40) for k in (1.5, 2.5)]),
    Strategy("opening_range", "Openingsuitbraak", "Koopt bij de eerste sluiting boven het hoogste punt van het eerste uur, met de stop onder dat uur, "
             "en stapt uiterlijk aan het eind van de dag uit.",
             opening_range, [{"target_r": r, "until": h} for r in (1.0, 2.0, 4.0) for h in (6, 12)], INTRADAY, per_session=True),
    Strategy("vwap_reversion", "VWAP-terugkeer", "Koopt ver onder de gemiddelde prijs van de dag (VWAP) en stapt uit bij die prijs of aan het eind van de dag.",
             vwap_reversion, [{"width": k, "after": n} for k in (1.5, 2.0, 2.5) for n in (4, 8)], INTRADAY),
    Strategy("inside_bar", "Inside bar met de trend", "Koopt als de koers boven de grote candle voor een inside bar sluit, in een stijgende trend, "
             "met de stop onder die candle.",
             inside_bar, [{"trend": n, "target_r": r} for n in (20, 50) for r in (1.5, 2.0, 3.0)]),
    Strategy("engulfing_trend", "Omhelzing met de trend", "Koopt na een groene candle die de rode ervoor helemaal bedekt, in een stijgende trend, "
             "met de stop onder die twee.",
             engulfing_trend, [{"trend": n, "target_r": r} for n in (20, 50, 100) for r in (1.5, 2.0, 3.0)]),
    Strategy("turtle", "Turtle", "Koopt een uitbraak zoals Donchian, met een stop op een vast aantal keer ATR.",
             turtle, [{"entry": n, "exit": m, "stop_atr": k} for n, m in ((10, 5), (20, 10), (55, 20)) for k in (2.0, 3.0)]),
)}
