"""Made-up candles to test the lab itself: a random walk, where every "discovery" is false, and a series with an
edge planted in it, which the lab has to find."""

import math
import random

from ..models import Candle

STEPS = 6  # price moves inside one candle


def _candles(count: int, seed: int, width: int, volatility: float, drift) -> list[Candle]:
    rng, price, out = random.Random(seed), 100.0, []
    for i in range(count):
        path = [price]
        for _ in range(STEPS):
            path.append(path[-1] * math.exp(drift(i) / STEPS + rng.gauss(0, volatility / STEPS**0.5) - volatility**2 / 2 / STEPS))
        price = path[-1]
        out.append(Candle(i * width, path[0], max(path), min(path), price, 1.0))
    return out


def random_walk(count: int, seed: int, width: int = 3600, volatility: float = 0.01) -> list[Candle]:
    """No trend, no memory: the expected change of every candle is zero."""
    return _candles(count, seed, width, volatility, lambda _: 0.0)


def planted_trend(count: int, seed: int, width: int = 3600, volatility: float = 0.01, strength: float = 0.008, period: int = 24) -> list[Candle]:
    """Trends that last `period` candles, up and down in turn: a rule that follows the trend has a real edge here."""
    return _candles(count, seed, width, volatility, lambda i: strength if (i // period) % 2 == 0 else -strength)
