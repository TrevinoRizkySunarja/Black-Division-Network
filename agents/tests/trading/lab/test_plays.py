"""The examples for the 3D stage: the shape the site reads, true to the simulator, and nothing from after the signal in a check."""

import json

import pytest

from blackdivision.departments.trading.lab.data import timeframes
from blackdivision.departments.trading.lab.plays import DATA, SHOWN, plays
from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.lab.walkforward import SECONDS

from ..pilot.helpers import wild

BOTS = {"tracker", "predictor", "commander", "maker", "reflector"}


def check(play: dict) -> None:
    assert set(play) >= {"key", "name", "market", "timeframe", "outcome", "candles", "lines", "signal", "entry", "stop", "target", "exit", "net", "checks"}
    n, signal, entry, out = len(play["candles"]), play["signal"], play["entry"], play["exit"]
    assert 45 <= n <= 70 and signal < entry["i"] == signal + 1 <= out["i"] < n
    assert play["name"] == STRATEGIES[play["key"]].name and play["timeframe"] in timeframes(play["market"])
    assert (play["net"] > 0) == (play["outcome"] == "win")
    stamps = [c[0] for c in play["candles"]]
    assert stamps == sorted(set(stamps)) and all(h >= max(o, c) and low <= min(o, c) for _, o, h, low, c in play["candles"])
    assert all(len(line["values"]) == n for line in play["lines"])
    assert play["checks"] and all(c["from"] <= c["to"] <= signal and c["bot"] in BOTS and c["text"] and "\u2014" not in c["text"] for c in play["checks"])


def test_plays_from_made_up_prices_have_the_right_shape():
    rows = plays({(m, t): wild(f"{m}{t}", 1500, SECONDS[t]) for _, where in SHOWN.values() for m, t in where}, Costs())
    assert {(p["key"], p["outcome"]) for p in rows} == {(k, o) for k in SHOWN for o in ("win", "loss")}
    for p in rows:
        check(p)


def test_the_file_on_the_site_is_what_the_site_expects():
    if not (DATA / "plays.json").exists():
        pytest.skip("web/src/trading3d/data/plays.json is not there")
    data = json.loads((DATA / "plays.json").read_text(encoding="utf-8"))
    assert "Papier, geen echt geld, geen advies" in data["disclaimer"] and len(data["plays"]) == 2 * len(SHOWN)
    for p in data["plays"]:
        check(p)
