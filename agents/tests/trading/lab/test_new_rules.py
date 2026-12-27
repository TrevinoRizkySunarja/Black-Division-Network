"""The rules of the second round, each on candles where the answer is known, and the clock of New York."""

import math
from datetime import UTC, date, datetime

import pytest

from blackdivision.departments.trading.candles import _engulfing
from blackdivision.departments.trading.lab.simulate import Costs, Segment, simulate
from blackdivision.departments.trading.lab.strategies import PARAMETERS, STRATEGIES, described, vwap_lines, with_stop
from blackdivision.departments.trading.models import Candle
from blackdivision.departments.trading.sessions import is_weekend, new_york, session

from .helpers import flat

HOUR = 3600


def ts(*when) -> int:
    return int(datetime(*when, tzinfo=UTC).timestamp())


def candle(at: int, o: float, h: float, low: float, c: float, v: float = 1.0) -> Candle:
    return Candle(at, o, h, low, c, v)


def test_new_york_changes_its_clock_on_the_right_sundays():
    assert new_york(ts(2026, 3, 8, 6, 59)) == ts(2026, 3, 8, 1, 59) and new_york(ts(2026, 3, 8, 7)) == ts(2026, 3, 8, 3)
    assert new_york(ts(2026, 11, 1, 5, 59)) == ts(2026, 11, 1, 1, 59) and new_york(ts(2026, 11, 1, 6)) == ts(2026, 11, 1, 1)
    assert session(ts(2026, 12, 28, 14, 30), True)[1:] == (0, 390) and session(ts(2026, 7, 6, 13, 30), True)[1] == 0
    assert session(ts(2026, 12, 28, 14, 30), False)[1:] == (870, 1440)


def test_the_weekend():
    days = {d: is_weekend((date(2026, 12, d) - date(1970, 1, 1)).days) for d in range(21, 28)}
    assert [d for d, off in days.items() if off] == [26, 27]


def test_macd_buys_once_on_the_cross():
    closes = [200 - i - 0.02 * i * i for i in range(60)] + [71 + 2 * i for i in range(40)]
    enter = STRATEGIES["macd"].plan(flat(closes), {"fast": 8, "slow": 21, "signal": 5}).enter
    buys = [i for i, e in enumerate(enter) if e == 1 and i >= 60]
    assert len(buys) == 1 and buys[0] < 65


def test_supertrend_turns_with_the_price():
    enter = STRATEGIES["supertrend"].plan(flat([100 + i for i in range(60)] + [160 - 3 * i for i in range(40)]), {"period": 10, "width": 3.0}).enter
    assert enter[55] == 1 and enter[-1] == -1


def test_keltner_needs_a_close_outside_the_channel():
    enter = STRATEGIES["keltner"].plan(flat([100 + (i % 2) for i in range(60)] + [110]), {"period": 20, "width": 2.5}).enter
    assert set(enter[:-1]) == {0} and enter[-1] == 1


def test_the_opening_range_buys_the_first_close_above_the_first_hour_and_is_out_at_the_end_of_the_day():
    day = ts(2026, 12, 28)
    rows = [candle(day + i * 900, 100, 101, 99, 100) for i in range(96)]
    rows[10] = candle(day + 10 * 900, 100, 103, 100, 102)
    rows[20] = candle(day + 20 * 900, 100, 103, 100, 102)  # a second time on the same day does not count
    plan = STRATEGIES["opening_range"].plan(rows, {"target_r": 2.0, "until": 12})
    assert [i for i, e in enumerate(plan.enter) if e] == [10] and plan.stop[10] == 3 and plan.target[10] == 6
    assert [i for i, out in enumerate(plan.leave_long) if out] == [95]


def test_a_stock_token_uses_the_first_hour_of_new_york_and_no_weekend():
    monday, saturday = ts(2026, 12, 28), ts(2026, 12, 26)
    for start, expected in ((monday, [16]), (saturday, [])):
        rows = [candle(start + i * HOUR, 100, 101, 99, 100) for i in range(24)]
        rows[5] = candle(start + 5 * HOUR, 100, 120, 100, 119)  # at night: nothing
        rows[16] = candle(start + 16 * HOUR, 100, 103, 100, 102)  # 11:00 in New York
        plan = STRATEGIES["opening_range"].plan(rows, {"target_r": 2.0, "until": 6, "us": 1})
        assert [i for i, e in enumerate(plan.enter) if e] == expected


def test_the_vwap_starts_again_every_day():
    day = ts(2026, 12, 28)
    rows = [candle(day + i * HOUR, 100, 100, 100, 100, 5) for i in range(24)] + [candle(day + 24 * HOUR, 200, 200, 200, 200, 1)]
    lines = vwap_lines(rows)
    assert lines[23][0] == 100 and lines[24] == (200, 0, 1) and math.isnan(vwap_lines([candle(day, 1, 1, 1, 1, 0)])[0][0])


def test_inside_bar_trades_the_break_of_the_big_candle_in_the_trend():
    rows = flat([100 + i for i in range(40)])
    rows += [candle(40 * HOUR, 139, 145, 138, 144), candle(41 * HOUR, 143, 144, 141, 142), candle(42 * HOUR, 142, 147, 142, 146)]
    plan = STRATEGIES["inside_bar"].plan(rows, {"trend": 20, "target_r": 2.0})
    assert [i for i, e in enumerate(plan.enter) if e] == [42] and plan.stop[42] == 8 and plan.target[42] == 16


def test_the_engulfing_rule_and_the_candle_library_agree_on_the_shape():
    rows = flat([100 + i for i in range(40)])
    rows += [candle(40 * HOUR, 139, 139.5, 137.5, 138), candle(41 * HOUR, 138, 142, 137.8, 141)]
    plan = STRATEGIES["engulfing_trend"].plan(rows, {"trend": 20, "target_r": 2.0})
    assert plan.enter[-1] == 1 and plan.stop[-1] == pytest.approx(3.5) and _engulfing(1.0, *rows[-2:])
    assert STRATEGIES["engulfing_trend"].name == "Omhelzing met de trend"


def test_turtle_is_donchian_with_a_stop():
    rows = flat([100 + (i % 5) for i in range(60)] + [120])
    p = {"entry": 20, "exit": 10, "stop_atr": 2.0}
    mine, plain = STRATEGIES["turtle"].plan(rows, p), STRATEGIES["donchian"].plan(rows, {"entry": 20, "exit": 10})
    assert mine.enter[-1] == plain.enter[-1] == 1 and mine.stop[-1] > 0 and plain.stop is None


def test_after_a_stop_the_same_signal_does_not_buy_again():
    prices = [100 + (i % 2) for i in range(30)] + [102 + i for i in range(20)] + [90, 121, 122, 123, 124]
    rows = flat(prices)
    plan = with_stop(STRATEGIES["momentum"].plan(rows, {"lookback": 20}), rows)
    trades = simulate(rows, [Segment(0, len(rows), plan)], Costs(0, 0), False).trades
    after = [t for t in trades if t.opened >= 51]
    assert plan.fresh and all(plan.enter[t.opened - 1] == 1 for t in trades)
    stopped = next(t for t in trades if t.reason == "stop")
    assert all(any(plan.enter[i] != 1 for i in range(stopped.closed, t.opened)) for t in after if t.opened > stopped.closed)


def test_every_parameter_has_a_dutch_name():
    names = {k for s in STRATEGIES.values() for p in s.grid for k in p}
    assert names == set(PARAMETERS)
    assert described({"fast": 20, "slow": 50, "stop_atr": 1.5, "us": 1}) == "snel gemiddelde 20, traag gemiddelde 50, stop (× ATR) 1,5"
