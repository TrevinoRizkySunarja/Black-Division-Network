import math
import statistics

import pytest

from blackdivision.departments.trading.indicators import atr, bollinger, ema, rsi, slope, sma
from blackdivision.departments.trading.models import Candle


def _same(actual: list[float], expected: list[float]) -> None:
    assert len(actual) == len(expected)
    for a, e in zip(actual, expected, strict=True):
        if math.isnan(e):
            assert math.isnan(a)
        else:
            assert a == pytest.approx(e, abs=1e-9)


def test_ema_matches_reference():
    # period 3 -> alpha 0.5, seeded with the SMA of the first three values (hand-computed)
    values = [2, 4, 6, 8, 12, 14, 16, 18, 20, 22]
    nan = float("nan")
    _same(ema(values, 3), [nan, nan, 4.0, 6.0, 9.0, 11.5, 13.75, 15.875, 17.9375, 19.96875])


def test_ema_shorter_than_period_is_all_nan():
    assert all(math.isnan(v) for v in ema([1.0, 2.0], 3))


def test_sma_reference():
    nan = float("nan")
    _same(sma([1, 2, 3, 4, 5], 2), [nan, 1.5, 2.5, 3.5, 4.5])


def test_rsi_bounds():
    up = [float(i) for i in range(1, 40)]
    down = list(reversed(up))
    wobble = [100 + (i % 5) * (-1) ** i for i in range(60)]
    assert all(math.isnan(v) for v in rsi(up)[:14])
    assert rsi(up)[-1] == pytest.approx(100.0)
    assert rsi(down)[-1] == pytest.approx(0.0)
    assert all(0.0 <= v <= 100.0 for v in rsi(wobble)[14:])


def test_rsi_reference_wilder():
    # period 2: changes +1, +1, -2, +1 -> seed gains 1, losses 0 -> 100; then Wilder smoothing
    values = [10, 11, 12, 10, 11]
    out = rsi(values, period=2)
    assert math.isnan(out[0]) and math.isnan(out[1])
    assert out[2] == pytest.approx(100.0)
    # step 3: gain (1*1 + 0)/2 = 0.5, loss (0*1 + 2)/2 = 1 -> rs 0.5 -> 33.333...
    assert out[3] == pytest.approx(100 - 100 / 1.5)
    # step 4: gain (0.5 + 1)/2 = 0.75, loss (1 + 0)/2 = 0.5 -> rs 1.5 -> 60
    assert out[4] == pytest.approx(60.0)


def test_atr_reference():
    candles = [
        Candle(0, 9, 10, 8, 9, 1),  # TR 2
        Candle(60, 9, 11, 9, 10, 1),  # TR max(2, 2, 0) = 2
        Candle(120, 10, 12, 9, 11, 1),  # TR max(3, 2, 1) = 3
        Candle(180, 11, 11, 10, 10.5, 1),  # TR max(1, 0, 1) = 1
        Candle(240, 10.5, 14, 12, 13, 1),  # TR max(2, 3.5, 1.5) = 3.5
    ]
    nan = float("nan")
    _same(atr(candles, 3), [nan, nan, 7 / 3, 17 / 9, 65.5 / 27])


def test_bollinger_middle_is_sma():
    values = [float(v) for v in [5, 7, 6, 8, 9, 7, 6, 10, 11, 9]]
    bands = bollinger(values, period=4, k=2.0)
    middles = sma(values, 4)
    for i, (lower, middle, upper) in enumerate(bands):
        if i < 3:
            assert math.isnan(lower) and math.isnan(middle) and math.isnan(upper)
            continue
        assert middle == pytest.approx(middles[i])
        sd = statistics.pstdev(values[i - 3 : i + 1])
        assert upper - middle == pytest.approx(2 * sd)
        assert middle - lower == pytest.approx(2 * sd)


def test_slope():
    assert slope([1.0, 2.0, 4.0]) == 2.0
    assert slope([1.0, 2.0, 4.0], n=2) == 3.0
    assert math.isnan(slope([1.0], n=1))
    assert math.isnan(slope([float("nan"), 1.0]))
