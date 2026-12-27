"""Candle patterns: fixed definitions, found on closed candles only, and a count of what happened after each of them.

The keys are those of the library (api/resources/trading/candles.json). A definition is what the books say, with a number for every
"long", "small" and "almost". The numbers are chosen once, before looking at any result, and are the same on every market:

    normal   the average range (high minus low) of the 8 candles before the pattern
    long     the body is at least 60% of its own range and at least 0.8 x normal
    tiny     a wick of at most 10% of the range; a doji has a body of at most 10% of the range
    room     an open may be 5% of a normal range on the wrong side of the last close, and two lows are the same within that. Candles
             open where the last one closed, give or take a tick; that tick must not decide whether a pattern exists
    trend    the close moved at least 2 x normal over those 8 candles, and is still on that side of their average

Bitcoin and ether trade day and night, so there are hardly any gaps. Patterns that need one are rare there. That is left as it is:
loosening the definition until something turns up would be measuring something else.
"""

from collections.abc import Callable
from statistics import fmean

from .lab.evidence import MIN_TRADES, Interval, block_bootstrap, corrected_low
from .models import Candle

BEFORE = 8  # candles before a pattern: for the normal size and the trend
AFTER = 5  # candles after a pattern: what is measured
ROOM = 0.05  # part of a normal range
ROUND_TRIP = 0.0055  # buying and selling once in the lab: 0.25% per side and the spread

Pattern = tuple[str, int, str, str, Callable[..., bool]]  # key, candles, trend needed, claim, test


def body(c: Candle) -> float:
    return abs(c.close - c.open)


def size(c: Candle) -> float:
    return c.high - c.low


def above(c: Candle) -> float:
    return c.high - max(c.open, c.close)


def below(c: Candle) -> float:
    return min(c.open, c.close) - c.low


def green(c: Candle) -> bool:
    return c.close > c.open


def red(c: Candle) -> bool:
    return c.close < c.open


def middle(c: Candle) -> float:
    return (c.open + c.close) / 2


def long(c: Candle, normal: float) -> bool:
    return body(c) >= 0.6 * size(c) and body(c) >= 0.8 * normal


def flipped(c: Candle) -> Candle:
    """The candle upside down: every pattern that points up has a twin that points down."""
    return Candle(c.ts, -c.open, -c.low, -c.high, -c.close, c.volume)


# --- one candle ------------------------------------------------------------------------------------

def _is_doji(c: Candle) -> bool:
    return size(c) > 0 and body(c) <= 0.1 * size(c)


def _doji(n: float, c: Candle) -> bool:
    return _is_doji(c) and min(above(c), below(c)) >= 0.2 * size(c) and size(c) < 2 * n


def _long_legged(n: float, c: Candle) -> bool:
    return _is_doji(c) and min(above(c), below(c)) >= 0.3 * size(c) and size(c) >= 2 * n


def _dragonfly(n: float, c: Candle) -> bool:
    return _is_doji(c) and above(c) <= 0.1 * size(c) and size(c) >= 0.8 * n


def _hammer(n: float, c: Candle) -> bool:
    return 0.1 * size(c) < body(c) and below(c) >= 2 * body(c) and above(c) <= 0.1 * size(c) and size(c) >= 0.8 * n


def _inverted_hammer(n: float, c: Candle) -> bool:
    return 0.1 * size(c) < body(c) and above(c) >= 2 * body(c) and below(c) <= 0.1 * size(c) and size(c) >= 0.8 * n


def _marubozu(n: float, c: Candle) -> bool:
    return green(c) and body(c) >= 0.95 * size(c) and body(c) >= 1.2 * n


def _spinning_top(n: float, c: Candle) -> bool:
    return 0.1 * size(c) < body(c) <= 0.35 * size(c) and min(above(c), below(c)) > body(c) and size(c) >= 0.8 * n


# --- two candles -----------------------------------------------------------------------------------

def _engulfing(n: float, a: Candle, b: Candle) -> bool:
    return red(a) and green(b) and b.open <= a.close + ROOM * n and b.close >= a.open and body(b) > body(a) and body(b) >= 0.8 * n


def _harami(n: float, a: Candle, b: Candle) -> bool:
    return red(a) and long(a, n) and green(b) and b.open >= a.close - ROOM * n and b.close <= a.open and body(b) <= 0.5 * body(a)


def _piercing(n: float, a: Candle, b: Candle) -> bool:
    return red(a) and long(a, n) and b.open < a.low and middle(a) < b.close < a.open


def _tweezer(n: float, a: Candle, b: Candle) -> bool:
    return red(a) and green(b) and abs(a.low - b.low) <= ROOM * n


def _inside(n: float, a: Candle, b: Candle) -> bool:
    return b.high <= a.high and b.low >= a.low and size(b) < size(a)


def _outside(n: float, a: Candle, b: Candle) -> bool:
    return b.high > a.high and b.low < a.low


# --- three candles and more --------------------------------------------------------------------------

def _morning_star(n: float, a: Candle, b: Candle, c: Candle) -> bool:
    small = body(b) <= 0.3 * body(a) and max(b.open, b.close) <= a.close + ROOM * n
    return red(a) and long(a, n) and small and green(c) and long(c, n) and c.close > middle(a)


def _soldiers(n: float, a: Candle, b: Candle, c: Candle) -> bool:
    each = all(green(x) and long(x, n) and above(x) <= 0.2 * size(x) for x in (a, b, c))
    return each and all(x.open <= y.open <= x.close + ROOM * n and y.close > x.close for x, y in ((a, b), (b, c)))


def _inside_up(n: float, a: Candle, b: Candle, c: Candle) -> bool:
    return _harami(n, a, b) and green(c) and c.close > a.open


def _outside_up(n: float, a: Candle, b: Candle, c: Candle) -> bool:
    return _engulfing(n, a, b) and green(c) and c.close > b.close


def _rising_three(n: float, a: Candle, *rest: Candle) -> bool:
    *small, last = rest
    quiet = all(red(x) and body(x) <= 0.5 * body(a) and x.high <= a.high and x.low >= a.low for x in small)
    return green(a) and long(a, n) and quiet and green(last) and long(last, n) and last.close > a.close


def _twin(test: Callable[..., bool]) -> Callable[..., bool]:
    return lambda n, *rows: test(n, *(flipped(c) for c in rows))


PATTERNS: tuple[Pattern, ...] = (
    ("doji", 1, "none", "undecided", _doji), ("long_legged_doji", 1, "none", "undecided", _long_legged),
    ("dragonfly_doji", 1, "down", "up", _dragonfly), ("gravestone_doji", 1, "up", "down", _twin(_dragonfly)),
    ("hammer", 1, "down", "up", _hammer), ("inverted_hammer", 1, "down", "up", _inverted_hammer),
    ("hanging_man", 1, "up", "down", _hammer), ("shooting_star", 1, "up", "down", _inverted_hammer),
    ("marubozu_up", 1, "none", "up", _marubozu), ("marubozu_down", 1, "none", "down", _twin(_marubozu)),
    ("spinning_top", 1, "none", "undecided", _spinning_top),
    ("bullish_engulfing", 2, "down", "up", _engulfing), ("bearish_engulfing", 2, "up", "down", _twin(_engulfing)),
    ("bullish_harami", 2, "down", "up", _harami), ("bearish_harami", 2, "up", "down", _twin(_harami)),
    ("piercing_line", 2, "down", "up", _piercing), ("dark_cloud_cover", 2, "up", "down", _twin(_piercing)),
    ("tweezer_bottom", 2, "down", "up", _tweezer), ("tweezer_top", 2, "up", "down", _twin(_tweezer)),
    ("inside_bar", 2, "none", "undecided", _inside), ("outside_bar", 2, "none", "undecided", _outside),
    ("morning_star", 3, "down", "up", _morning_star), ("evening_star", 3, "up", "down", _twin(_morning_star)),
    ("three_white_soldiers", 3, "down", "up", _soldiers), ("three_black_crows", 3, "up", "down", _twin(_soldiers)),
    ("three_inside_up", 3, "down", "up", _inside_up), ("three_inside_down", 3, "up", "down", _twin(_inside_up)),
    ("three_outside_up", 3, "down", "up", _outside_up), ("three_outside_down", 3, "up", "down", _twin(_outside_up)),
    ("rising_three_methods", 5, "up", "up", _rising_three), ("falling_three_methods", 5, "down", "down", _twin(_rising_three)),
)


def _trend(before: list[Candle], normal: float) -> str:
    moved, last = before[-1].close - before[0].close, before[-1].close
    if abs(moved) < 2 * normal or (last - fmean(c.close for c in before)) * moved <= 0:
        return "none"
    return "up" if moved > 0 else "down"


def detect(candles: list[Candle]) -> dict[str, list[int]]:
    """Per pattern the index of the last candle of every hit. A hit only depends on that candle and the ones before it."""
    out: dict[str, list[int]] = {key: [] for key, *_ in PATTERNS}
    context = {}
    for first in range(BEFORE, len(candles)):
        before = candles[first - BEFORE:first]
        normal = fmean(size(c) for c in before)
        context[first] = normal, _trend(before, normal)
    for key, count, trend, _, test in PATTERNS:
        for last in range(BEFORE + count - 1, len(candles)):
            normal, found = context[last - count + 1]
            if normal > 0 and (trend == "none" or trend == found) and test(normal, *candles[last - count + 1:last + 1]):
                out[key].append(last)
    return out


# --- what happened after them -------------------------------------------------------------------------

def _moves(candles: list[Candle]) -> list[float]:
    """Per candle: from the next open to the close five candles later. The last five have no answer yet."""
    return [candles[i + AFTER].close / candles[i + 1].open - 1 for i in range(len(candles) - AFTER)]


def candle_stats(series: dict[tuple[str, str], list[Candle]]) -> list[dict]:
    """Per pattern and timeframe, over all markets together: how often, the move after it in the direction the book claims, the same
    for every candle of those markets, and how sure the difference is. Costs are not taken off."""
    pooled: dict[tuple[str, str], list[tuple[int, float, float]]] = {}
    claims = {key: claim for key, _, _, claim, _ in PATTERNS}
    frames = []
    for (_, timeframe), candles in sorted(series.items()):
        if len(candles) <= BEFORE + AFTER:
            continue
        frames.append(timeframe)
        moves = _moves(candles)
        usual = fmean(moves)
        for key, hits in detect(candles).items():
            sign = -1 if claims[key] == "down" else 1
            pooled.setdefault((key, timeframe), []).extend((candles[i].ts, sign * moves[i], sign * usual) for i in hits if i < len(moves))
    tried = sum(1 for _, claim in claims.items() if claim != "undecided") * len(set(frames))
    order = {t: i for i, t in enumerate(("5m", "15m", "1h", "4h", "1d"))}
    return [_stat(key, timeframe, claims[key], sorted(rows), tried)
            for (key, timeframe), rows in sorted(pooled.items(), key=lambda x: (list(claims).index(x[0][0]), order[x[0][1]]))]


def _stat(key: str, timeframe: str, claim: str, rows: list[tuple[int, float, float]], tried: int) -> dict:
    extra = [move - usual for _, move, usual in rows]
    margin = block_bootstrap(extra, f"{key}:{timeframe}") if len(rows) > 1 else None
    verdict, why = _judge(claim, extra, margin, tried)
    return {
        "pattern": key, "timeframe": timeframe, "count": len(rows), "mean_move": _round(fmean(m for _, m, _ in rows)) if rows else None,
        "baseline": _round(fmean(u for *_, u in rows)) if rows else None, "difference": _round(fmean(extra)) if rows else None,
        "interval": [_round(margin.low), _round(margin.high)] if margin else None, "verdict": verdict, "why": why,
    }


def _round(value: float) -> float:
    return round(value, 6) or 0.0


def _judge(claim: str, extra: list[float], margin: Interval | None, tried: int) -> tuple[str, str]:
    """The lab's rules: 30 cases, the margin above zero, and still above zero after counting every pattern that was looked at."""
    count = len(extra)
    if claim == "undecided":
        return "none", f"{_seen(count)} Het boek belooft hier geen richting, dus er is niets om te bewijzen. Het cijfer is de gewone beweging omhoog of omlaag."
    if count < MIN_TRADES or margin is None:
        return "none", f"{_seen(count)} Onder de {MIN_TRADES} keer valt er niets te zeggen."
    span = f"tussen {_pct(margin.low)} en {_pct(margin.high)}"
    if margin.high < 0:
        return "none", f"{_seen(count)} Daarna ging de koers juist minder de beloofde kant op dan gewoonlijk: het verschil ligt {span}."
    if margin.low <= 0:
        return "none", f"{_seen(count)} Het verschil met een gewone candle ligt {span}. Nul zit daarbij, dus dit kan toeval zijn."
    small = "" if margin.mean > ROUND_TRIP else f" Eén keer kopen en verkopen kost ongeveer {_pct(ROUND_TRIP)}, dus het verschil is kleiner dan de kosten."
    if corrected_low(margin, count, tried) <= 0:
        return "weak", f"{_seen(count)} Het verschil ligt {span}, maar niet meer boven nul als je meetelt dat er {tried} metingen zijn gedaan.{small}"
    half = count // 2
    if fmean(extra[:half]) <= 0 or fmean(extra[half:]) <= 0:
        return "weak", f"{_seen(count)} Het verschil ligt {span}, maar niet in beide helften van de tijd.{small}"
    return "strong_so_far", f"{_seen(count)} Het verschil ligt {span}, ook na correctie voor {tried} metingen en in beide helften.{small} Dat zegt niets over morgen."


def _seen(count: int) -> str:
    return "Niet één keer gezien." if count == 0 else f"{count} keer gezien."


def _pct(value: float) -> str:
    return f"{value * 100:.2f}".replace(".", ",") + "%"
