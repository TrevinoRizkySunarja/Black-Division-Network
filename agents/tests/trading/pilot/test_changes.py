"""Bijsturen: each change only under its condition, never past a setting, and only from the list."""

import pytest

from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.pilot import changes, review
from blackdivision.departments.trading.pilot.choose import Challenge
from blackdivision.departments.trading.pilot.engine import Run, _slot, new_state, step
from blackdivision.departments.trading.pilot.report import report
from blackdivision.departments.trading.pilot.review import Answer
from blackdivision.departments.trading.pilot.settings import PilotSettings
from blackdivision.departments.trading.pilot.trial import one_part, period

from .helpers import END, check_report, world

COSTS = Costs(0.0025, 0.0005)
NOW = END


def run(**kw) -> Run:
    settings = PilotSettings(**{"markets": ("BTC/EUR", "ETH/EUR"), "style": "day", "strategies": ("ema_trend", "macd"), **kw})
    r = Run(new_state(settings, NOW), settings, world("changes", settings, 420), COSTS, None, None)
    for m in settings.markets:
        r.s["slots"][m] = {**_slot("15m"), "state": "active", "rule": "ema_trend", "params": {"fast": 5, "slow": 20}, "checked": NOW // (60 * 900)}
    return r


def kinds(r: Run) -> list[str]:
    return [o["kind"] for o in changes.options(r, NOW)]


def test_nothing_to_change_is_the_normal_state():
    assert kinds(run()) == []
    b = review.brief(run(), NOW, [])
    assert review.by_rules(b).choice == [] and "Niets veranderd" in review.by_rules(b).summary


def test_the_risk_goes_down_at_half_and_again_at_three_quarters_of_the_allowed_fall():
    r = run(max_drawdown=0.2, risk_per_trade=0.01)
    r.s["peak"] = 10_000
    for balance, steps, risk in ((9100, 0, None), (8990, 0, 0.005), (8990, 1, None), (8490, 1, 0.0025), (8490, 2, None)):
        r.s["balance"], r.s["steps"] = balance, steps
        found = [o for o in changes.options(r, NOW) if o["kind"] == "lower_risk"]
        assert [o["after"] for o in found] == ([] if risk is None else [risk])


def test_the_risk_goes_back_one_step_and_never_above_the_setting():
    r = run(risk_per_trade=0.005)
    r.s["count"] = 2
    assert "raise_risk" not in kinds(r)  # it is at the setting
    r.s["steps"] = 2
    option = next(o for o in changes.options(r, NOW) if o["kind"] == "raise_risk")
    assert (option["before"], option["after"]) == (0.00125, 0.0025)
    changes.apply(r, option, NOW)
    changes.apply(r, next(o for o in changes.options(r, NOW) if o["kind"] == "raise_risk"), NOW)
    assert r.risk() == 0.005 and "raise_risk" not in kinds(r)


@pytest.mark.parametrize("why", ["a loss", "no trades", "still far down"])
def test_the_risk_stays_down_after(why):
    r = run()
    r.s["steps"], r.s["count"] = 1, 0 if why == "no trades" else 3
    if why == "a loss":
        r.s["since"]["equity"] = 10_100
    if why == "still far down":
        r.s["peak"] = 10_900
        r.s["since"]["equity"] = 9_000
    assert "raise_risk" not in kinds(r)


def test_a_market_is_paused_only_with_thirty_trades_that_all_say_the_same():
    r = run()
    slot = r.s["slots"]["BTC/EUR"]
    slot["nets"] = [-0.01, -0.002, 0.001] * 9
    assert "pause_market" not in kinds(r)  # 27 trades
    slot["nets"] = [-0.01, -0.002, 0.001] * 12
    option = changes.options(r, NOW)[0]
    assert option["kind"] == "pause_market" and option["market"] == "BTC/EUR" and "36 trades" in option["reason"]
    changes.apply(r, option, NOW)
    assert slot["state"] == "paused" and "pause_market" not in kinds(r)
    slot["nets"] = [0.02, -0.019] * 20
    slot["state"] = "active"
    assert "pause_market" not in kinds(r)  # it can be chance


def test_fewer_trades_when_the_costs_eat_the_moves():
    r = run()
    slot = r.s["slots"]["ETH/EUR"]
    slot.update(nets=[0.001] * 12, paid=60.0, moved=100.0)
    option = changes.options(r, NOW)[0]
    assert (option["kind"], option["before"], option["after"]) == ("fewer_trades", "15m", "1h")
    changes.apply(r, option, NOW)
    assert slot["tf"] == "1h" and slot["base"] == "15m" and slot["rule"] is None and slot["state"] == "cash"
    slot.update(nets=[0.001] * 12, paid=40.0, moved=100.0)
    assert "fewer_trades" not in kinds(r)


def test_another_rule_only_after_sixty_candles_and_when_it_won_on_both(monkeypatch):
    r = run()
    asked = []
    monkeypatch.setattr(changes, "challenge", lambda *a: asked.append(a) or Challenge("macd", {"fast": 8, "slow": 21, "signal": 5}, 0.03, -0.01, 4))
    assert kinds(r) == [] and not asked  # looked at in this block of 60 candles already
    for slot in r.s["slots"].values():
        slot["checked"] = None
    options = changes.options(r, NOW)
    assert [o["kind"] for o in options] == ["switch_rule", "switch_rule"] and "+3,00%" in options[0]["reason"]
    changes.apply(r, options[0], NOW)
    assert r.s["slots"]["BTC/EUR"]["rule"] == "macd" and r.s["slots"]["BTC/EUR"]["nets"] == []


def test_a_paused_market_waits_sixty_candles_and_needs_a_rule_that_made_something(monkeypatch):
    r = run()
    monkeypatch.setattr(changes, "recovered", lambda *a: Challenge("macd", {"fast": 8, "slow": 21, "signal": 5}, 0.01, 0.0, 2))
    r.s["slots"]["BTC/EUR"].update(state="paused", paused_at=NOW - 59 * 900)
    assert kinds(r) == []
    r.s["slots"]["BTC/EUR"]["paused_at"] = NOW - 60 * 900
    assert kinds(r) == ["resume_market"]
    monkeypatch.setattr(changes, "recovered", lambda *a: None)
    assert kinds(r) == []


def losing(**kw):
    """A pilot that is far down at the end of a day, one day before the review."""
    settings = PilotSettings(markets=("BTC/EUR",), strategies=("ema_trend",), risk_per_trade=0.01, max_drawdown=0.2, **kw)
    series = world("losing", settings, 400)
    end = max(c.ts for c in series["BTC/EUR", "4h"]) + 14_400 - 10 * 86_400
    state = one_part(new_state(settings, end - 86_400), settings, series, end, COSTS)
    return settings, series, end, {**state, "peak": state["balance"] / 0.88, "positions": {}, "orders": {}}


def test_auto_applies_at_once_and_ask_waits_for_a_person():
    settings, series, end, state = losing()
    after = one_part(state, settings, series, end + 86_400, COSTS)
    made = after["reviews"][-1]["changes"]
    assert [(c["kind"], c["status"]) for c in made] == [("lower_risk", "applied")] and after["steps"] == 1

    settings, series, end, state = losing(adjust="ask")
    asked = one_part(state, settings, series, end + 86_400, COSTS)
    [change] = asked["reviews"][-1]["changes"]
    assert change["status"] == "proposed" and asked["steps"] == 0 and change["id"] in asked["pending"]
    later = one_part(asked, settings, series, end + 3 * 86_400, COSTS)
    assert [c["kind"] for r in later["reviews"] for c in r["changes"]].count("lower_risk") == 1  # the same question is not asked twice

    yes = step(asked, settings, {}, COSTS, decisions=[{"change_id": change["id"], "accept": True}, {"change_id": "c1-made-up", "accept": True}])
    assert yes["steps"] == 1 and yes["reviews"][-1]["changes"][0]["status"] == "accepted" and not yes["pending"]
    no = step(asked, settings, {}, COSTS, decisions=[{"change_id": change["id"], "accept": False}])
    assert no["steps"] == 0 and no["reviews"][-1]["changes"][0]["status"] == "rejected"
    twice = step(yes, settings, {}, COSTS, decisions=[{"change_id": change["id"], "accept": True}])
    assert twice == yes
    check_report(report(yes, settings), settings)


def test_new_settings_take_open_proposals_off_the_table():
    settings, series, end, state = losing(adjust="ask")
    asked = one_part(state, settings, series, end + 86_400, COSTS)
    [change] = asked["reviews"][-1]["changes"]
    new = settings.model_copy(update={"risk_per_trade": 0.0025})
    after = step(asked, new, {}, COSTS, decisions=[{"change_id": change["id"], "accept": True}])
    found = next(c for r in after["reviews"] for c in r["changes"])
    assert found["status"] == "rejected" and "Vervallen" in found["effect"] and after["steps"] == 0
    assert "risico per trade van 1,00% naar 0,25%" in after["reviews"][-1]["summary"]


@pytest.mark.parametrize("choice", [["c1-lower_risk-alles", "x"], ["bestaat-niet"], None])
def test_a_choice_outside_the_list_is_not_used(choice):
    settings, series, end, state = losing()

    def chooser(brief):
        return Answer(choice, "Een samenvatting", by="claude") if choice else None

    after = step(state, settings, series, COSTS, chooser=chooser)
    assert {r["by"] for r in after["reviews"]} == {"rules"} and after["reviews"][-1]["summary"]


def test_a_good_choice_is_carried_out_and_signed():
    settings, series, end, state = losing()

    def chooser(brief):
        return Answer([o["id"] for o in brief["options"]][:1], "Mijn eigen tekst over deze dag.", ["Goed"], ["Slecht"], "claude")

    after = step(state, settings, series, COSTS, chooser=chooser)
    first = next(r for r in after["reviews"] if r["changes"])
    assert first["by"] == "claude" and first["summary"].startswith("Mijn eigen") and first["changes"][0]["kind"] == "lower_risk"
    check_report(report(after, settings), settings, trial=False)


def test_two_changes_on_one_market_are_one_too_many():
    options = [{"id": "a", "market": "BTC/EUR"}, {"id": "b", "market": "BTC/EUR"}, {"id": "c", "market": None}]
    assert review.checked(Answer(["a", "b"], "x"), options) is None
    assert review.checked(Answer(["a", "a"], "x"), options) is None
    assert review.checked(Answer(["a", "c"], "x"), options) is not None


def test_the_effect_of_a_change_is_written_at_the_next_review():
    settings, series, end, state = losing()
    after = one_part(state, settings, series, end + 3 * 86_400, COSTS)
    assert next(c for r in after["reviews"] for c in r["changes"])["effect"].startswith("Sindsdien")


@pytest.mark.parametrize("seed", range(3))
def test_a_busy_pilot_stays_within_the_contract(seed):
    settings = PilotSettings(markets=("BTC/EUR", "ETH/EUR", "AAPLx/USD"), style="day", strategies=("inside_bar", "macd", "engulfing_trend"), risk_per_trade=0.01,
                             max_exposure=1.0)
    series = world(f"many{seed}", settings, 900)
    start, end = period(settings, series)
    state = one_part(new_state(settings, start), settings, series, end, COSTS)
    assert all(len(r["changes"]) <= 2 for r in state["reviews"])
    check_report(report(state, settings), settings)
