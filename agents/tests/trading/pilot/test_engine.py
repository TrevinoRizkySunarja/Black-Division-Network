"""The engine on stories where every step is known."""

import copy
from dataclasses import replace

import pytest

from blackdivision.departments.trading.lab import strategies
from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.strategies import Plan, Strategy
from blackdivision.departments.trading.pilot.engine import Run, needed, new_state, step
from blackdivision.departments.trading.pilot.report import report
from blackdivision.departments.trading.pilot.settings import PilotSettings
from blackdivision.departments.trading.pilot.trial import until

from .helpers import FOUR, START, check_report, line

COSTS = Costs(0.0025, 0.0005)
KEY = ("BTC/EUR", "4h")


@pytest.fixture
def rule(monkeypatch):
    """A rule that reads its signal from the volume: 7 is buy, 8 is short, 9 is leave. The stop is 10 away from the price."""

    def plan(candles, params):
        n = len(candles)
        return Plan([1 if c.volume == 7 else -1 if c.volume == 8 else 0 for c in candles], [c.volume == 9 for c in candles],
                    [c.volume == 9 for c in candles], [10.0] * n, None)

    monkeypatch.setitem(strategies.STRATEGIES, "ema_trend", Strategy("ema_trend", "Demo", "Een regel voor de test.", plan, [{"fast": 1, "slow": 2}]))


def story(marks: dict[int, int], prices: dict[int, float], count: int = 60, gaps: dict[int, float] | None = None):
    """240 candles in which the rule earned, then the story. `marks`: 7 buy, 8 short, 9 leave, at the close of that candle.
    `gaps`: candles that are somewhere else altogether."""
    train = [100 + (i % 20) for i in range(240)]
    rows = line(train + [prices.get(i, 100.0) for i in range(count)])
    out = []
    for i, c in enumerate(rows):
        mark = (7 if i % 20 == 1 else 9 if i % 20 == 18 else 1) if i < 238 else marks.get(i - 240, 1)
        there = (gaps or {}).get(i - 240)
        out.append(replace(c, volume=mark, **({"open": there, "high": there, "low": there, "close": there} if there else {})))
    return {KEY: out}


def settings(**kw) -> PilotSettings:
    return PilotSettings(**{"markets": ("BTC/EUR",), "strategies": ("ema_trend",), "max_exposure": 1.0, "risk_per_trade": 0.01, "daily_loss": 0.05, **kw})


BEGIN = START + 240 * FOUR


def go(series, s, upto=60, state=None, **kw):
    return step(state or new_state(s, BEGIN), s, until(series, BEGIN + upto * FOUR), COSTS, **kw)


def test_it_buys_at_the_next_open_with_fee_and_half_the_spread(rule):
    s = settings()
    series = story({3: 7}, {})
    before = go(series, s, 4)
    assert not before["positions"] and before["orders"]["BTC/EUR"]["open"]["sign"] == 1  # decided at the close, nothing bought yet
    after = go(series, s, 5, before)
    p = after["positions"]["BTC/EUR"]
    assert p["opened_ts"] == BEGIN + 4 * FOUR and p["entry"] == pytest.approx(100 * 1.00025) and p["stop"] == pytest.approx(90)
    loss = p["size"] * (p["entry"] - 90 * (1 - 0.00025) + 0.0025 * (p["entry"] + 90 * (1 - 0.00025)))
    assert loss == pytest.approx(100, rel=0.001)  # 1% of 10.000, costs included
    assert after["balance"] == pytest.approx(10_000 - p["size"] * p["entry"] * 0.0025)


def test_a_stop_hit_loses_the_risk_and_no_more(rule):
    s = settings()
    state = go(story({3: 7}, {8: 85.0}), s, 12)
    trade = state["trades"][-1]
    assert trade["reason"] == "stop geraakt" and trade["pnl"] == pytest.approx(-100, rel=0.001)
    assert trade["out_price"] == pytest.approx(90 * (1 - 0.00025))
    assert state["balance"] == pytest.approx(9900, abs=0.1)
    check_report(report(state, s), s)


def test_a_gap_through_the_stop_is_worse_than_the_stop(rule):
    state = go(story({3: 7}, {}, gaps={8: 70.0}), settings(), 10)
    assert "gat" in state["trades"][-1]["reason"] and state["trades"][-1]["pnl"] < -250


def test_the_rule_says_leave_and_it_sells_at_the_next_open(rule):
    state = go(story({3: 7, 6: 9}, {7: 104.0}), settings(), 9)
    trade = state["trades"][-1]
    assert trade["reason"] == "de regel zegt: eruit" and trade["out_ts"] == BEGIN + 7 * FOUR and trade["out_price"] == pytest.approx(100 * 0.99975)


def test_shorts_only_when_they_are_on(rule):
    series = story({3: 8}, {})
    assert not go(series, settings(), 6)["positions"]
    state = go(series, settings(shorts=True), 6)
    assert state["positions"]["BTC/EUR"]["side"] == "short" and state["positions"]["BTC/EUR"]["stop"] == pytest.approx(110)


def test_the_day_stop_blocks_new_positions_until_tomorrow(rule):
    s = settings(daily_loss=0.01)
    state = go(story({1: 7, 3: 7, 13: 7}, {}, gaps={3: 85.0}), s, 20)
    halts = [e for e in state["log"] if e["kind"] == "halt"]
    assert len(halts) == 1 and "Vandaag" in halts[0]["text"]
    assert state["count"] == 1 and state["positions"]["BTC/EUR"]["opened_ts"] == BEGIN + 14 * FOUR  # not the signal of candle 3


def test_the_biggest_fall_stops_the_pilot_until_a_person_starts_it(rule):
    s = settings(max_drawdown=0.05, daily_loss=0.05)
    series = story({3: 7, 9: 7, 50: 7}, {}, 80, gaps={5: 40.0})
    state = go(series, s, 80)
    r = report(state, s)
    assert r["status"] == "stopped" and not state["positions"] and state["count"] == 1 and "Alleen een mens" in r["now"]
    check_report(r, s)
    halted = state["halt"]
    held = go(story({3: 7}, {}, 80, gaps={5: 85.0}), settings(max_drawdown=0.05), 5) | {"peak": 11_000}
    closing = go(story({3: 7}, {}, 80, gaps={9: 95.0}), s, 6, held)
    moment = report(closing, s)  # the limit was passed at this close; the sale is at the next open
    assert moment["status"] == "stopped" and moment["positions"] and "Alles gaat dicht" in moment["now"]
    closed = report(go(story({3: 7}, {}, 80), s, 7, closing), s)
    assert closed["status"] == "stopped" and not closed["positions"] and closed["trades"][-1]["out_ts"] == BEGIN + 6 * FOUR
    assert go(series, s, 80, state) == state
    again = go(series, s, 80, state, started=halted + 45 * FOUR)
    assert again["halt"] is None and report(again, s)["status"] != "stopped" and again["peak"] == pytest.approx(again["balance"])


def test_while_it_was_off_stops_still_worked_but_nothing_new_was_bought(rule):
    s = settings()
    series = story({3: 7, 10: 7, 20: 7}, {8: 85.0})
    held = go(series, s, 6)
    assert held["positions"]
    back = go(series, s, 30, held, started=BEGIN + 15 * FOUR)
    assert back["trades"][0]["reason"].startswith("stop") and back["count"] == 1
    assert back["positions"]["BTC/EUR"]["opened_ts"] == BEGIN + 21 * FOUR  # the signal of candle 10 fell in the time it was off


def test_a_market_that_is_switched_off_is_sold_at_the_next_open(rule):
    one, two = settings(markets=("BTC/EUR", "ETH/EUR")), settings(markets=("ETH/EUR",))
    series = story({3: 7}, {})
    series["ETH/EUR", "4h"] = line([100 + (i % 3) for i in range(300)])
    held = go(series, one, 6)
    assert "BTC/EUR" in held["positions"] and ("BTC/EUR", "4h") in needed(held, two)
    after = go(series, two, 8, held)
    assert after["trades"][-1]["reason"] == "deze markt staat niet meer aan" and not after["positions"]
    assert any(r["summary"].startswith("Instellingen veranderd: markten van 2 naar 1") for r in after["reviews"])
    assert [m["market"] for m in report(after, two)["markets"]] == ["ETH/EUR"]
    assert after["start"] == 10_000 and len(after["trades"]) == 1  # money and history stay


def test_lower_risk_in_the_settings_holds_for_the_next_position(rule):
    s, careful = settings(), settings(risk_per_trade=0.0025)
    series = story({3: 7, 6: 9, 10: 7}, {})
    after = go(series, careful, 13, go(series, s, 9))
    p = after["positions"]["BTC/EUR"]
    assert p["size"] * 10 < 0.0025 * 10_000


def test_the_input_is_never_changed(rule):
    s = settings()
    state = go(story({3: 7}, {}), s, 5)
    copied = copy.deepcopy(state)
    go(story({3: 7, 6: 9}, {}), s, 20, state)
    assert state == copied


def test_a_market_without_data_holds_nobody_up(rule):
    s = settings(markets=("BTC/EUR", "ETH/EUR"))
    series = story({3: 7}, {})
    series["ETH/EUR", "4h"] = line([100 + (i % 3) for i in range(300)])[:250]
    state = go(series, s, 40)
    assert state["clock"] == BEGIN + 40 * FOUR  # after three candles the others go on
    waiting = go(series, s, 12)
    assert waiting["clock"] <= BEGIN + 12 * FOUR


def test_risk_only_goes_back_up_to_the_setting(rule):
    s = settings()
    run = Run(new_state(s, BEGIN), s, story({}, {}), COSTS, None, None)
    for steps, wanted in ((0, 0.01), (1, 0.005), (2, 0.0025)):
        run.s["steps"] = steps
        assert run.risk() == pytest.approx(wanted) and run.risk() <= s.risk_per_trade
