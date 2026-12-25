"""Every rule only knows the past, and says what its name says."""

import math
import random

import pytest

from blackdivision.departments.trading.entry import Entry
from blackdivision.departments.trading.lab.strategies import STRATEGIES, _previous_extreme
from blackdivision.departments.trading.lab.synthetic import planted_trend, random_walk
from blackdivision.departments.trading.models import Quote

from .helpers import flat

CASES = [(s, p) for s in STRATEGIES.values() for p in s.grid]


@pytest.mark.parametrize(("strategy", "params"), CASES, ids=lambda v: getattr(v, "key", None) or "-".join(str(x) for x in v.values()))
def test_a_signal_never_changes_when_the_future_does(strategy, params):
    past, cut = random_walk(260, seed=1), 180
    other = past[:cut] + [c.__class__(c.ts, c.open * 3, c.high * 3, c.low * 2, c.close * 3, 9.0) for c in past[cut:]]
    a, b, short = (strategy.plan(rows, params) for rows in (past, other, past[:cut]))
    for name in ("enter", "leave_long", "leave_short", "stop", "target"):
        x, y, z = (getattr(v, name) for v in (a, b, short))
        if x is None:
            assert y is None and z is None
            continue
        assert repr(x[:cut]) == repr(y[:cut]) == repr(z)  # repr: nan equals nan
        assert len(x) == len(past)


@pytest.mark.parametrize("strategy", STRATEGIES.values(), ids=lambda s: s.key)
def test_every_rule_trades_both_ways_somewhere(strategy):
    signals = {s for seed in range(3) for p in strategy.grid for s in strategy.plan(planted_trend(600, seed), p).enter}
    assert signals == {-1, 0, 1}


def test_the_lab_judges_the_same_entry_rule_as_the_desk_trades():
    """Entry.propose looks at the last candle of a list; the lab computes all candles at once."""
    rule, seen = STRATEGIES["desk_entry"], 0
    for seed in range(4):
        candles = random_walk(400, seed)
        plan = rule.plan(candles, rule.grid[0])
        for i in range(51, len(candles)):
            window = candles[: i + 1]
            proposal = Entry().propose("BTC/EUR", window, 10_000, Quote(window[-1].close, window[-1].close))
            assert plan.enter[i] == (0 if proposal is None else 1 if proposal.side == "long" else -1)
            if proposal:
                seen += 1
                assert plan.stop[i] == pytest.approx(abs(window[-1].close - proposal.stop))
                assert plan.target[i] == pytest.approx(abs(proposal.target - window[-1].close))
    assert seen > 5


def test_the_channel_leaves_out_the_current_candle():
    rng = random.Random(3)
    values = [rng.random() for _ in range(80)]
    for n in (1, 5, 20):
        for sign, pick in ((1, max), (-1, min)):
            got = _previous_extreme(values, n, sign)
            assert all(math.isnan(v) for v in got[:n])
            assert got[n:] == [pick(values[i - n:i]) for i in range(n, len(values))]


def test_trend_rules_are_long_when_the_price_rises():
    up = flat([100 + i for i in range(120)])
    for key in ("ema_trend", "momentum", "donchian"):
        assert STRATEGIES[key].plan(up, STRATEGIES[key].grid[0]).enter[-1] == 1
