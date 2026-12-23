"""Indicators as pure functions without numpy. Every list is aligned to its input, with nan before warm-up."""

import math

from .models import Candle

NAN = float("nan")


def sma(values: list[float], period: int) -> list[float]:
    out = [NAN] * len(values)
    total = 0.0
    for i, v in enumerate(values):
        total += v
        if i >= period:
            total -= values[i - period]
        if i >= period - 1:
            out[i] = total / period
    return out


def ema(values: list[float], period: int) -> list[float]:
    """Exponential moving average, alpha 2/(period+1), seeded with the SMA of the first `period` values."""
    out = [NAN] * len(values)
    if len(values) < period:
        return out
    alpha = 2 / (period + 1)
    prev = sum(values[:period]) / period
    out[period - 1] = prev
    for i in range(period, len(values)):
        prev = alpha * values[i] + (1 - alpha) * prev
        out[i] = prev
    return out


def rsi(values: list[float], period: int = 14) -> list[float]:
    """Wilder's RSI. The first value appears after `period` changes."""
    out = [NAN] * len(values)
    if len(values) <= period:
        return out
    changes = [values[i] - values[i - 1] for i in range(1, len(values))]
    gain = sum(max(c, 0.0) for c in changes[:period]) / period
    loss = sum(max(-c, 0.0) for c in changes[:period]) / period
    out[period] = _rsi_value(gain, loss)
    for i in range(period, len(changes)):
        c = changes[i]
        gain = (gain * (period - 1) + max(c, 0.0)) / period
        loss = (loss * (period - 1) + max(-c, 0.0)) / period
        out[i + 1] = _rsi_value(gain, loss)
    return out


def _rsi_value(gain: float, loss: float) -> float:
    if loss == 0:
        return 50.0 if gain == 0 else 100.0
    return 100 - 100 / (1 + gain / loss)


def atr(candles: list[Candle], period: int = 14) -> list[float]:
    """Wilder's average true range, seeded with the mean of the first `period` true ranges."""
    out = [NAN] * len(candles)
    if len(candles) < period:
        return out
    tr = [candles[0].high - candles[0].low]
    for prev, c in zip(candles, candles[1:]):
        tr.append(max(c.high - c.low, abs(c.high - prev.close), abs(c.low - prev.close)))
    value = sum(tr[:period]) / period
    out[period - 1] = value
    for i in range(period, len(candles)):
        value = (value * (period - 1) + tr[i]) / period
        out[i] = value
    return out


def bollinger(values: list[float], period: int = 20, k: float = 2.0) -> list[tuple[float, float, float]]:
    """(lower, middle, upper) per value; middle is the SMA, the bands are k population standard deviations."""
    out: list[tuple[float, float, float]] = [(NAN, NAN, NAN)] * len(values)
    for i in range(period - 1, len(values)):
        window = values[i - period + 1 : i + 1]
        mean = sum(window) / period
        sd = math.sqrt(sum((v - mean) ** 2 for v in window) / period)
        out[i] = (mean - k * sd, mean, mean + k * sd)
    return out


def slope(values: list[float], n: int = 1) -> float:
    """Change over the last n steps; nan when there is not enough data."""
    if len(values) <= n:
        return NAN
    return values[-1] - values[-1 - n]
