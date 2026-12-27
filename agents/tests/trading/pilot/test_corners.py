"""Corners an independent review found: each of these went wrong once."""

import pytest

from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.walkforward import SECONDS
from blackdivision.departments.trading.pilot import changes
from blackdivision.departments.trading.pilot.engine import Run, new_state, step
from blackdivision.departments.trading.pilot.report import report
from blackdivision.departments.trading.pilot.settings import PilotSettings

from .helpers import END, FOUR, check_report, world

DAY = SECONDS["1d"]
BOTH = ("BTC/EUR", "ETH/EUR")


def cut(series, at, without=None):
    """What the market had given by then: closed candles only."""
    return {key: [c for c in rows if c.ts + SECONDS[key[1]] <= at] for key, rows in series.items() if key[0] != without}


def wide(**kw) -> PilotSettings:
    return PilotSettings(**{"markets": BOTH, "strategies": ("macd", "supertrend", "donchian", "ema_trend"), "risk_per_trade": 0.01, "max_exposure": 1.0,
                            "max_drawdown": 0.3, "daily_loss": 0.05, **kw})


@pytest.mark.parametrize("seed", range(3))
def test_longer_candles_never_close_a_position_before_it_was_opened(seed):
    st = wide()
    new = PilotSettings(**{**st.data(), "style": "position"})
    series, begin, held = world(f"s{seed}", st, 720, 0.02), END - 200 * FOUR, 0
    s = new_state(st, begin)
    for i in range(1, 100):
        at = begin + i * FOUR
        s = step(s, st, cut(series, at))
        if s["positions"] and at % DAY and i % 3 == 0:
            held += 1
            after = step(s, new, cut(series, at))
            assert not after["positions"]  # closed at once, on the last known price: no day without a stop
            later = step(after, new, cut(series, at + 3 * DAY))
            assert all(t["in_ts"] <= t["out_ts"] for t in later["trades"])
            check_report(report(later, new), new)
    assert held > 5


def test_the_day_loss_holds_a_whole_day_on_daily_candles():
    hit = 0
    for seed in range(3):
        st = wide(style="position", strategies=("macd", "donchian", "momentum", "ema_trend"), max_positions=6, daily_loss=0.01)
        series, begin = world(f"D{seed}", st, 700, 0.05), END - 200 * DAY
        s = new_state(st, begin)
        for d in range(1, 200):
            at = begin + d * DAY
            before = s
            s = step(s, st, cut(series, at))
            if any(e["ts"] == at and "Geen nieuwe posities tot morgen" in e["text"] for e in s["log"]) and s["halt"] is None:
                hit += 1
                assert s["day_stop"] == at and report(s, st)["status"] == "day_stop"
                assert not any(o["open"] for o in s["orders"].values())
            elif before["day_stop"] is not None:
                assert s["day_stop"] is None  # a day without a new loss is free again
            check_report(report(s, st), st)
    assert hit > 5


def test_strict_also_counts_when_a_market_comes_back_from_a_pause():
    asked = []

    def told(*args):
        asked.append(args[-2:])

    st = wide(markets=("BTC/EUR",), evidence="strict")
    series = world("S1", st, 700, 0.012)
    begin = END - 200 * FOUR
    run = Run(step(new_state(st, begin), st, cut(series, begin + FOUR)), st, cut(series, END), Costs(), None, None)
    run.s["slots"]["BTC/EUR"].update(state="paused", paused_at=begin)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(changes, "recovered", told)
        changes._resume(run, "BTC/EUR", run.s["slots"]["BTC/EUR"], END)
    assert asked == [(True, run.tried())]


@pytest.mark.parametrize("seed", range(4))
def test_strict_never_trades_after_a_pause_without_evidence(seed):
    st = wide(markets=("BTC/EUR",), strategies=("macd", "donchian", "momentum", "ema_trend"))
    strict = PilotSettings(**{**st.data(), "evidence": "strict"})
    series, begin = world(f"S{seed}", st, 700, 0.012), END - 300 * FOUR
    now = begin + FOUR
    run = Run(step(new_state(st, begin), st, cut(series, now)), st, cut(series, now), Costs(), None, None)
    changes.apply(run, changes._option(now, "pause_market", "BTC/EUR", "active", "paused", "x"), now)
    s = step(run.s, strict, cut(series, END))
    assert s["count"] == 0


def test_a_silent_market_does_not_keep_a_rule_that_was_taken_away():
    st = wide(strategies=("macd", "momentum"))
    new = PilotSettings(**{**st.data(), "strategies": ["donchian", "supertrend"]})
    seen = 0
    for seed in range(4):
        series, begin = world(f"Q{seed}", st, 700), END - 100 * FOUR
        at = begin + 5 * FOUR
        s = step(new_state(st, begin), st, cut(series, at))
        if s["slots"]["ETH/EUR"]["state"] != "active" or "ETH/EUR" in s["positions"]:
            continue
        seen += 1
        for k in range(1, 20):
            s = step(s, new, cut(series, at + k * FOUR, without="ETH/EUR"))
            r = report(s, new)
            assert next(m for m in r["markets"] if m["market"] == "ETH/EUR")["state"] == "cash"
            assert all(m["rule"] in new.strategies for m in r["markets"] if m["state"] == "active")
        s = step(s, new, cut(series, at + 20 * FOUR))  # it answers again and gets a rule like any other
        assert s["slots"]["ETH/EUR"]["bucket"] is not None
    assert seen


def test_the_limits_are_checked_when_a_market_comes_back():
    st = wide(strategies=("momentum", "ema_trend"), max_drawdown=0.05, daily_loss=0.01, max_positions=6)
    back = 0
    for seed in range(14, 60):
        series, begin = world(f"Z{seed}", st, 420, 0.02), END - 150 * FOUR
        at = begin + 60 * FOUR
        s = step(new_state(st, begin), st, cut(series, at))
        if "ETH/EUR" not in s["positions"] or s["halt"]:
            continue
        back += 1
        s = step(s, st, cut(series, at + 7 * FOUR, without="ETH/EUR"))
        s = step(s, st, cut(series, at + 7 * FOUR))
        r = report(s, st)
        assert r["risk"]["day_loss"] <= st.daily_loss + 1e-4 or r["status"] in ("day_stop", "stopped")
    assert back > 5


def test_it_says_so_when_every_market_is_paused():
    st = wide()
    series, begin = world("P1", st, 500), END - 100 * FOUR
    s = step(new_state(st, begin), st, cut(series, begin + FOUR))
    s["positions"], s["orders"] = {}, {}
    for slot in s["slots"].values():
        slot["state"] = "paused"
    assert "gepauzeerd" in report(s, st)["now"]
