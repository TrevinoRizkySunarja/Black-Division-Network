"""Random settings on random markets: no setting is ever passed, and nothing depends on how often the engine was called."""

import random

import pytest

from blackdivision.departments.trading.feed import MARKETS
from blackdivision.departments.trading.lab.data import kind
from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.pilot.engine import new_state, step
from blackdivision.departments.trading.pilot.report import report
from blackdivision.departments.trading.pilot.settings import PilotSettings
from blackdivision.departments.trading.pilot.trial import one_part, period, until
from blackdivision.departments.trading.pilot.words import local_day

from .helpers import SECONDS, check_report, world

COSTS = Costs(0.0025, 0.0005)
SEEN: dict[int, tuple] = {}
SEEDS = 24
HARD = range(1000, 1012)


def some_settings(rng: random.Random) -> PilotSettings:
    style = rng.choice(("day", "swing", "position"))
    rules = [k for k, s in STRATEGIES.items() if style == "day" or not s.timeframes]
    return PilotSettings(
        budget=rng.choice((1000, 10_000, 100_000)), markets=tuple(rng.sample(MARKETS, rng.randint(1, 4))), style=style,
        strategies=tuple(rng.sample(rules, rng.randint(1, 3))), shorts=rng.random() < 0.6, risk_per_trade=rng.choice((0.0025, 0.005, 0.01)),
        max_exposure=rng.choice((0.1, 0.35, 1.0)), max_positions=rng.randint(1, 4), daily_loss=rng.choice((0.01, 0.02, 0.05)),
        max_drawdown=rng.choice((0.05, 0.1, 0.3)), adjust=rng.choice(("auto", "ask")), review_every=rng.choice(("day", "week")))


def money(state: dict) -> float:
    return state["balance"] + sum((1 if p["side"] == "long" else -1) * ((state["slots"][m]["price"] or p["entry"]) - p["entry"]) * p["size"]
                                  for m, p in state["positions"].items())


def used(state: dict) -> float:
    """What is in the market, and what may still go in at the next opens."""
    held = sum(p["size"] * (state["slots"][m]["price"] or p["entry"]) for m, p in state["positions"].items()
               if not (m in state["orders"] and state["orders"][m]["close"]))
    return held + sum(o["open"]["most"] for o in state["orders"].values() if o["open"])


@pytest.mark.parametrize("seed", [*range(SEEDS), *HARD])
def test_no_setting_is_ever_passed(seed):
    rng = random.Random(seed)
    settings = some_settings(rng)
    if seed in HARD:  # wild markets, a lot in the market and little patience: these get to the biggest allowed fall
        settings = settings.model_copy(update={"style": "swing", "strategies": ("macd", "donchian", "bollinger"), "risk_per_trade": 0.01,
                                               "max_exposure": 1.0, "max_positions": 4, "daily_loss": 0.05, "max_drawdown": 0.05,
                                               "markets": ("BTC/EUR", "ETH/EUR", "NVDAx/USD", "TSLAx/USD")})
    series = world(str(seed), settings, 600, 0.04) if seed in HARD else world(str(seed), settings, 400, rng.choice((0.008, 0.02, 0.035)))
    start, end = period(settings, series)
    moments = sorted({c.ts + SECONDS[key[1]] for key, rows in series.items() for c in rows if start < c.ts + SECONDS[key[1]] <= end})
    state = new_state(settings, start)
    opened, decided = 0, {}  # what the money was when an order was made; a stock's order can wait while crypto moves
    for at in moments:
        before = state
        state = one_part(before, settings, series, at, COSTS)
        assert state["steps"] in (0, 1, 2)
        assert state["balance"] - sum(p["size"] * p["entry"] for p in state["positions"].values()) > -0.01 * settings.budget  # never on credit
        assert len(set(state["positions"]) | {m for m, o in state["orders"].items() if o["open"]}) <= settings.max_positions
        new = [m for m, o in state["orders"].items() if o["open"] and o["ts"] == state["clock"] > before["clock"]]
        decided |= {(m, state["clock"]): money(state) for m in new}
        if new:
            assert used(state) <= settings.max_exposure * money(state) * (1 + 1e-9)
        for m in new:
            assert state["orders"][m]["open"]["risk"] <= settings.risk_per_trade * money(state) * (1 + 1e-9)
        for m, p in state["positions"].items():
            order = before["orders"].get(m)
            if m not in before["positions"] and order and order["open"] and p["opened_ts"] >= order["ts"]:
                opened += 1
                sign, o = (1 if p["side"] == "long" else -1), order["open"]
                loss = p["size"] * (sign * (p["entry"] - p["stop"]) + p["stop"] * COSTS.spread / 2 + COSTS.fee * (p["entry"] + p["stop"]))
                assert loss <= o["risk"] * (1 + 1e-9) and p["size"] * p["entry"] <= o["most"] * (1 + 1e-9)
                assert o["risk"] <= settings.risk_per_trade * decided[m, order["ts"]] * (1 + 1e-9)
            assert p["side"] == "long" or (settings.shorts and kind(m) == "crypto")
        if state["day_stop"]:
            assert not [p for p in state["positions"].values() if p["opened_ts"] >= state["day_stop"] and local_day(p["opened_ts"]) == local_day(state["day_stop"])]
        if state["halt"]:
            assert not [p for p in state["positions"].values() if p["opened_ts"] >= state["halt"]]
    r = report(state, settings)
    check_report(r, settings)
    SEEN[seed] = (opened, r["trades_count"], r["status"], r["costs"])


def test_the_random_markets_had_enough_in_them():
    """The test above proves nothing when nobody traded."""
    if len(SEEN) < SEEDS + len(HARD):
        pytest.skip("only with the whole file")
    assert sum(opened for opened, *_ in SEEN.values()) > 100
    assert "stopped" in {s[2] for s in SEEN.values()}


@pytest.mark.parametrize("seed", range(6))
def test_one_go_gives_the_same_as_many_small_steps(seed):
    rng = random.Random(100 + seed)
    settings = some_settings(rng)
    series = world(f"d{seed}", settings, 380, 0.02)
    start, end = period(settings, series)
    whole = one_part(new_state(settings, start), settings, series, end, COSTS)
    state, at = new_state(settings, start), start
    while at < end:
        at = min(end, at + rng.randint(1, 90 * 3600))
        state = one_part(state, settings, series, at, COSTS)
    assert state == whole
    assert one_part(whole, settings, series, end, COSTS) == whole  # nothing new: nothing changes


@pytest.mark.parametrize("seed", range(4))
def test_the_future_changes_nothing_in_the_past(seed):
    rng = random.Random(200 + seed)
    settings = some_settings(rng)
    series = world(f"a{seed}", settings, 380, 0.02)
    start, end = period(settings, series)
    cut = start + (end - start) // 2
    other = world(f"b{seed}", settings, 380, 0.03)
    changed = {key: [mine if mine.ts + SECONDS[key[1]] <= cut else theirs for mine, theirs in zip(rows, other[key], strict=True)] for key, rows in series.items()}
    mine = report(one_part(new_state(settings, start), settings, series, end, COSTS), settings)
    theirs = report(one_part(new_state(settings, start), settings, changed, end, COSTS), settings)
    for name, stamp in (("trades", "out_ts"), ("reviews", "ts")):
        width = max(SECONDS[t] for _, t in series) if name == "trades" else 1  # a trade carries the time its candle opened
        past = [[x for x in r[name] if x[stamp] + width <= cut] for r in (mine, theirs)]
        if name == "reviews":  # what a change did later may differ, that is what the effect is for
            past = [[{**v, "changes": [{**c, "effect": None, "status": None} for c in v["changes"]]} for v in rows] for rows in past]
            past = [rows[-20:] if len(mine["reviews"]) < 60 else [] for rows in past]
        assert past[0] == past[1]


def test_a_moving_window_of_candles_gives_the_same_plans():
    """Kraken only sends the last 720 candles; the same day must not come out differently because older ones fell off."""
    settings = PilotSettings(markets=("BTC/EUR",), strategies=("macd", "supertrend", "ema_trend"))
    series = world("window", settings, 900, 0.015)
    start, end = period(settings, series)
    whole = one_part(new_state(settings, start), settings, series, end, COSTS)
    state, at = new_state(settings, start), start
    while at < end:
        at = min(end, at + 40 * 3600)
        state = step(state, settings, {key: rows[-500:] for key, rows in until(series, at).items()}, COSTS)
    assert [t for t in state["trades"]] == [t for t in whole["trades"]] and state["balance"] == whole["balance"]
