"""Fills, costs and the equity curve, with sums that can be checked by hand."""

import pytest

from blackdivision.departments.trading.lab.simulate import Costs, Segment, drawdown, hold, returns, sharpe, simulate
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.lab.synthetic import random_walk

from .helpers import HOUR, flat, plan

FREE = Costs(0.0, 0.0)


def play(candles, p, costs=FREE, shorts=False):
    return simulate(candles, [Segment(1, len(candles), p)], costs, shorts)


def test_a_signal_fills_at_the_next_open_and_never_at_its_own_close():
    candles = flat([100, 100, 110, 120, 130], opens=[100, 100, 104, 115, 121])
    out = play(candles, plan([0, 1, 0, 0, 0], leave=[3]))
    trade = out.trades[0]
    assert (trade.in_ts, trade.in_price, trade.out_ts, trade.out_price) == (2 * HOUR, 104, 4 * HOUR, 121)
    assert trade.net == pytest.approx(121 / 104 - 1)
    assert out.equity == pytest.approx([1, 110 / 104, 120 / 104, 121 / 104])


def test_costs_are_fee_and_half_the_spread_on_both_fills():
    candles = flat([100, 100, 110, 110], opens=[100, 100, 100, 110])
    trade = play(candles, plan([0, 1, 0, 0], leave=[2]), Costs(0.0025, 0.0005)).trades[0]
    bought, sold = 100 * 1.00025, 110 * 0.99975
    assert (trade.in_price, trade.out_price) == pytest.approx((bought, sold))
    assert trade.net == pytest.approx((sold - bought - 0.0025 * (sold + bought)) / bought)


def test_shorts_only_exist_when_allowed_and_win_when_the_price_falls():
    candles = flat([100, 100, 90, 90], opens=[100, 100, 100, 90])
    p = plan([0, -1, 0, 0], leave=[2])
    assert play(candles, p).trades == []
    short = play(candles, p, shorts=True).trades[0]
    assert short.side == "short" and short.net == pytest.approx(0.1)


def test_a_stop_counts_before_a_target_in_the_same_candle_and_a_gap_fills_worse():
    wide = flat([100, 100, 100, 100])
    wide[2] = wide[2].__class__(2 * HOUR, 100, 125, 85, 100, 1.0)  # touches both
    assert play(wide, plan([0, 1, 0, 0], [], stop=10, target=20)).trades[0].out_price == 90
    gap = flat([100, 100, 100, 70, 70], opens=[100, 100, 100, 75, 70])
    assert play(gap, plan([0, 1, 0, 0, 0], [], stop=10, target=20)).trades[0].out_price == 75
    up = flat([100, 100, 100, 130, 130])
    assert play(up, plan([0, 1, 0, 0, 0], [], stop=10, target=20)).trades[0].out_price == 120


def test_an_open_position_is_closed_at_the_end_with_costs():
    out = play(flat([100, 100, 105]), plan([0, 1, 0], leave=[]), Costs(0.0025, 0.0005))
    assert len(out.trades) == 1 and out.equity[-1] == pytest.approx(1 + out.trades[0].net)


def test_a_position_is_closed_by_the_rule_that_opened_it():
    candles = flat([100] * 8)
    first, second = plan([0, 1] + [0] * 6, leave=[5]), plan([0] * 8, leave=[3, 4])
    out = simulate(candles, [Segment(1, 4, first), Segment(4, 8, second)], FREE, False)
    assert [t.out_ts for t in out.trades] == [6 * HOUR]


@pytest.mark.parametrize("strategy", STRATEGIES.values(), ids=lambda s: s.key)
def test_costs_always_lower_the_result(strategy):
    """Same signals, same moments: every single trade and the account end lower when the costs go up."""
    traded = 0
    for seed in range(6):
        candles = random_walk(500, seed)
        for params in strategy.grid:
            p = strategy.plan(candles, params)
            runs = [play(candles, p, costs, shorts=True) for costs in (FREE, Costs(0.0025, 0.0), Costs(0.0025, 0.0005), Costs(0.005, 0.0005))]
            assert len({tuple((t.in_ts, t.out_ts, t.side) for t in r.trades) for r in runs}) == 1
            traded += len(runs[0].trades)
            for cheap, dear in zip(runs, runs[1:]):
                assert all(a.net > b.net for a, b in zip(cheap.trades, dear.trades, strict=True))
                assert dear.equity[-1] < cheap.equity[-1] or not cheap.trades
    assert traded > 10


def test_the_account_is_the_product_of_its_trades():
    candles = random_walk(600, 5)
    strategy = STRATEGIES["momentum"]
    out = play(candles, strategy.plan(candles, {"lookback": 10}), Costs(), shorts=True)
    total = 1.0
    for t in out.trades:
        total *= 1 + t.net
    assert len(out.trades) > 20 and out.equity[-1] == pytest.approx(total)


def test_benchmark_and_risk_figures():
    candles = flat([100, 100, 80, 120], opens=[100, 100, 100, 80])
    assert hold(candles, 1, 4, FREE) == pytest.approx([1, 0.8, 1.2])
    assert hold(candles, 1, 4, Costs())[-1] < 1.2
    assert drawdown([1.1, 0.88, 1.2]) == pytest.approx(0.2)
    assert drawdown([0.9]) == pytest.approx(0.1)  # measured from the start as well
    assert returns([1.1, 0.99]) == pytest.approx([0.1, -0.1])
    assert sharpe([0.0, 0.0], 365) == 0.0 and sharpe([0.01, 0.03], 1) == pytest.approx(2)


def test_a_short_that_loses_the_whole_account_ends_there():
    candles = flat([100, 150, 230, 300, 150, 60, 50], opens=[100, 100, 150, 230, 300, 150, 60])
    out = play(candles, plan([-1, 0, 0, 0, 1, 0, 0], []), shorts=True)
    assert [t.net for t in out.trades] == [-1]  # never the profit of the fall after the account was gone
    assert out.equity[1:] == pytest.approx([0] * 5, abs=1e-6)
