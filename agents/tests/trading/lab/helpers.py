from blackdivision.departments.trading.lab.strategies import Plan
from blackdivision.departments.trading.models import Candle

HOUR = 3600


def flat(closes: list[float], opens: list[float] | None = None) -> list[Candle]:
    """Candles with a given open and close; the high and low are the outer ones."""
    opens = opens or [closes[0], *closes[:-1]]
    return [Candle(i * HOUR, o, max(o, c), min(o, c), c, 1.0) for i, (o, c) in enumerate(zip(opens, closes, strict=True))]


def plan(enter: list[int], leave: list[int], stop: float | None = None, target: float | None = None) -> Plan:
    """`leave` lists the candles after which a position is closed."""
    n = len(enter)
    out = [i in leave for i in range(n)]
    return Plan(enter, out, out, [stop] * n if stop else None, [target] * n if target else None)
