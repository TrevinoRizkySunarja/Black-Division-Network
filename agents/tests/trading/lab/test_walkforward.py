"""The whole pipeline: no look-ahead, nothing found in noise, a planted edge found, and the stored record."""

import json

import pytest

from blackdivision.departments.trading.lab.run import table
from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.lab.synthetic import planted_trend, random_walk
from blackdivision.departments.trading.lab.walkforward import Job, run_job, walk
from blackdivision.departments.trading.models import Candle

FIELDS = {"id", "strategy", "name", "rule", "pair", "timeframe", "side", "from", "to", "params", "combinations", "net_return",
          "benchmark_return", "max_drawdown", "benchmark_drawdown", "trades", "win_rate", "profit_factor", "sharpe", "mean_trade",
          "interval", "verdict", "why", "candles", "trades_list", "equity"}


def _job(strategy: str, candles, side: str = "long", costs: Costs = Costs(), tried: int = 540) -> dict:
    return run_job(Job(strategy, "BTC/EUR", "1h", side, candles, costs, tried))


@pytest.mark.parametrize("strategy", STRATEGIES.values(), ids=lambda s: s.key)
def test_changing_the_future_never_changes_the_past(strategy):
    """Signals, the choice of parameters and the fills before a moment are the same whatever happens after it."""
    candles = random_walk(700, seed=11)
    for cut in (300, 455, 620):
        wild = [Candle(c.ts, c.open * 2, c.high * 4, c.low / 3, c.close * (3 if i % 2 else 0.5), 1.0) for i, c in enumerate(candles[cut:])]
        a, b = (walk(rows, strategy, 240, 60, Costs(), True) for rows in (candles, candles[:cut] + wild))
        moment = candles[cut].ts
        assert [t for t in a.outcome.trades if t.out_ts < moment] == [t for t in b.outcome.trades if t.out_ts < moment]
        assert [(t.in_ts, t.in_price) for t in a.outcome.trades if t.in_ts < moment] == [(t.in_ts, t.in_price) for t in b.outcome.trades if t.in_ts < moment]
        assert a.outcome.equity[: cut - 240] == b.outcome.equity[: cut - 240]
        windows = (cut - 240) // 60 + 1  # the last of these is chosen at the cut or before it
        assert a.chosen[:windows] == b.chosen[:windows]


def test_the_test_above_would_catch_a_peek():
    """A rule that looks one candle ahead must fail the same comparison, or the comparison proves nothing."""
    from blackdivision.departments.trading.lab.strategies import Strategy, _by_state

    peek = Strategy("peek", "", "", lambda rows, p: _by_state([1 if b.close > a.close else -1 for a, b in zip(rows, [*rows[1:], rows[-1]])]), [{}])
    candles, cut = random_walk(500, 1), 400
    other = candles[:cut] + [Candle(c.ts, c.open, c.high, c.low / 9, c.low / 9, 1.0) for c in candles[cut:]]
    a, b = (walk(rows, peek, 240, 60, Costs(0, 0), True).outcome for rows in (candles, other))
    changed = a.trades != b.trades
    assert changed and a.equity[-1] > 5  # and looking ahead is absurdly profitable


def test_only_unseen_windows_count():
    candles = random_walk(700, 2)
    done = walk(candles, STRATEGIES["momentum"], 240, 60, Costs(), False)
    assert done.start == 240 and len(done.chosen) == 8 and len(done.outcome.equity) == 460
    assert all(t.in_ts >= candles[240].ts for t in done.outcome.trades)
    with pytest.raises(ValueError):
        walk(candles[:240], STRATEGIES["momentum"], 240, 60, Costs(), False)


def test_a_random_walk_gives_no_evidence_in_nearly_all_runs():
    """The measured rates over many more seeds are in docs/strategy-lab.md (lab/calibrate.py)."""
    verdicts = [_job(key, random_walk(720, seed), "long_short" if seed % 2 else "long")["verdict"] for seed in range(12) for key in STRATEGIES]
    assert verdicts.count("none") >= 0.97 * len(verdicts) and "strong_so_far" not in verdicts


def test_even_without_costs_noise_is_rarely_called_evidence():
    verdicts = [_job("momentum", random_walk(1500, seed), "long_short", Costs(0, 0))["verdict"] for seed in range(30)]
    assert verdicts.count("none") >= 26 and "strong_so_far" not in verdicts


def test_a_planted_edge_is_found():
    for seed in range(3):
        r = _job("momentum", planted_trend(2500, seed), "long_short")
        assert r["verdict"] == "strong_so_far" and r["interval"][0] > 0 and r["trades"] >= 30
    assert _job("momentum", planted_trend(2500, 0), "long_short", tried=1)["verdict"] == "strong_so_far"


def test_the_record_matches_the_contract():
    r = _job("ema_trend", random_walk(1000, 3), "long_short")
    assert set(r) == FIELDS
    assert r["id"] == "ema_trend:BTC-EUR:1h:long_short" and r["combinations"] == 9 and set(r["params"]) == {"fast", "slow"}
    assert "gesimuleerd" in r["rule"] and "gesimuleerd" not in _job("ema_trend", random_walk(1000, 3))["rule"]
    assert len(r["candles"]) == 300 and len(r["equity"]) == 400
    assert r["equity"][0][1:] == [1.0, 1.0]
    assert r["equity"][-1][1:] == pytest.approx([1 + r["net_return"], 1 + r["benchmark_return"]], abs=1e-4)
    assert all(t["in_ts"] >= r["candles"][0][0] for t in r["trades_list"]) and r["trades_list"]
    assert set(r["trades_list"][0]) == {"side", "in_ts", "in_price", "out_ts", "out_price", "net"}
    json.dumps(r, allow_nan=False)


def test_a_rule_that_never_trades_still_gives_a_valid_record():
    r = _job("desk_entry", [Candle(i * 3600, 100, 100, 100, 100, 0.0) for i in range(400)])
    assert [r[k] for k in ("trades", "win_rate", "profit_factor", "sharpe", "mean_trade", "interval", "verdict")] == [0, None, None, None, None, None, "none"]
    assert "| geen | Geen bewijs |" in table([r])
    json.dumps(r, allow_nan=False)
