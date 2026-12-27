"""The candle detectors: our own examples, near misses, no look-ahead, and every example of the library."""

import json
import random
from pathlib import Path

import pytest

from blackdivision.departments.trading.candles import AFTER, BEFORE, PATTERNS, candle_stats, detect
from blackdivision.departments.trading.lab.synthetic import random_walk
from blackdivision.departments.trading.models import Candle

LIBRARY = Path(__file__).parents[3] / "api" / "resources" / "trading" / "candles.json"
FALL = [(120 - 2 * i, 120.2 - 2 * i, 117.8 - 2 * i, 118 - 2 * i) for i in range(10)]  # ends at 100, each candle 2.4 tall
RISE = [(200 - o, 200 - low, 200 - high, 200 - c) for o, high, low, c in FALL]  # the same upside down, also to 100
CALM = [(100, 101.2, 98.8, 100.5) if i % 2 else (100.5, 101.2, 98.8, 100) for i in range(10)]


def rows(*parts) -> list[Candle]:
    return [Candle(i * 3600, *r, 1.0) for i, r in enumerate([r for part in parts for r in part])]


def down(*candles):
    """The mirror of a pattern around 100."""
    return [(200 - o, 200 - low, 200 - high, 200 - c) for o, high, low, c in candles]


UP = {
    "dragonfly_doji": (FALL, [(100, 100.1, 97, 100.05)]),
    "hammer": (FALL, [(99.5, 100.1, 97, 100)]),
    "marubozu_up": (CALM, [(100, 104, 100, 104)]),
    "bullish_engulfing": (FALL, [(100, 100.2, 98.8, 99), (99, 102, 98.9, 101.5)]),
    "bullish_harami": (FALL, [(100, 100.1, 96.9, 97), (98, 98.9, 97.8, 98.8)]),
    "piercing_line": (FALL, [(100, 100.1, 96.9, 97), (96.5, 99.2, 96.4, 99)]),
    "tweezer_bottom": (FALL, [(100, 100.2, 98, 98.5), (98.5, 99.6, 98.05, 99.4)]),
    "morning_star": (FALL, [(100, 100.1, 96.9, 97), (96.8, 97.1, 96.2, 96.5), (96.7, 99.4, 96.6, 99.3)]),
    "three_white_soldiers": (FALL, [(100, 102.1, 99.9, 102), (101.5, 104.1, 101.4, 104), (103.5, 106.1, 103.4, 106)]),
    "three_inside_up": (FALL, [(100, 100.1, 96.9, 97), (98, 98.9, 97.8, 98.8), (98.8, 100.6, 98.7, 100.4)]),
    "three_outside_up": (FALL, [(100, 100.2, 98.8, 99), (99, 102, 98.9, 101.5), (101.4, 103, 101.2, 102.8)]),
    "rising_three_methods": (RISE, [(100, 104.1, 99.9, 104), (103.5, 103.6, 102.8, 103), (103, 103.1, 102.2, 102.4), (102.4, 102.5, 101.5, 101.8),
                                    (101.9, 105.1, 101.8, 105)]),
}
DOWN = {"dragonfly_doji": "gravestone_doji", "marubozu_up": "marubozu_down", "bullish_engulfing": "bearish_engulfing", "bullish_harami": "bearish_harami",
        "piercing_line": "dark_cloud_cover", "tweezer_bottom": "tweezer_top", "morning_star": "evening_star", "three_white_soldiers": "three_black_crows",
        "three_inside_up": "three_inside_down", "three_outside_up": "three_outside_down", "rising_three_methods": "falling_three_methods"}
EXAMPLES = {
    **UP, **{DOWN[k]: (down(*before), down(*pattern)) for k, (before, pattern) in UP.items() if k in DOWN},
    "inverted_hammer": (FALL, [(99.3, 102.2, 99.2, 100)]), "hanging_man": (RISE, [(99.5, 100.1, 97, 100)]), "shooting_star": (RISE, [(100, 102.9, 99.2, 99.3)]),
    "doji": (CALM, [(100, 101, 99, 100.05)]), "long_legged_doji": (CALM, [(100, 103, 97, 100.1)]), "spinning_top": (CALM, [(100, 101.2, 98.8, 100.5)]),
    "inside_bar": (CALM, [(100, 103, 99, 102), (101.5, 102, 100, 100.8)]), "outside_bar": (CALM, [(100, 100.6, 99.5, 100.3), (100.3, 102, 98.5, 99)]),
}


def test_every_pattern_has_its_own_example():
    assert set(EXAMPLES) == {key for key, *_ in PATTERNS} and len(PATTERNS) == 31


@pytest.mark.parametrize("key", EXAMPLES)
def test_a_clear_example_is_found_on_its_last_candle(key):
    candles = rows(*EXAMPLES[key])
    assert len(candles) - 1 in detect(candles)[key]


@pytest.mark.parametrize("key", [key for key, _, trend, *_ in PATTERNS if trend != "none"])
def test_the_same_candles_without_the_trend_before_them_are_nothing(key):
    assert detect(rows(CALM, EXAMPLES[key][1]))[key] == []


@pytest.mark.parametrize(("key", "pattern"), [
    ("doji", [(100, 101, 99, 100.3)]), ("hammer", [(98.5, 100.1, 97, 100)]), ("hammer", [(99.5, 101, 97, 100)]), ("bullish_engulfing", [(100, 100.2, 98.8, 99), (99, 100, 98.9, 99.9)]),
    ("bullish_harami", [(100, 100.1, 96.9, 97), (97.2, 99.9, 97.1, 99.8)]), ("piercing_line", [(100, 100.1, 96.9, 97), (97, 99.2, 96.9, 99)]),
    ("morning_star", [(100, 100.1, 96.9, 97), (96.8, 97.1, 96.2, 96.5), (96.7, 98.4, 96.6, 98.3)]), ("tweezer_bottom", [(100, 100.2, 98, 98.5), (98.5, 99.6, 98.3, 99.4)]),
    ("three_white_soldiers", [(100, 102.1, 99.9, 102), (102.5, 104.6, 102.4, 104.5), (103.5, 106.1, 103.4, 106)]),
])
def test_almost_is_not_the_pattern(key, pattern):
    assert detect(rows(FALL if key != "doji" else CALM, pattern))[key] == []


def test_the_future_never_changes_a_hit():
    candles = random_walk(400, 3)
    whole, rng = detect(candles), random.Random(1)
    for cut in rng.sample(range(BEFORE, 400), 25):
        part = detect(candles[:cut])
        assert part == {key: [i for i in hits if i < cut] for key, hits in whole.items()}


def test_empty_short_and_flat_input_is_fine():
    assert set(detect([])) == set(EXAMPLES) and not any(detect(rows(CALM[:5])).values())
    assert not any(detect([Candle(i, 5, 5, 5, 5, 0) for i in range(50)]).values())


def test_the_examples_of_the_library_are_recognised_as_themselves():
    if not LIBRARY.exists():
        pytest.skip("api/resources/trading/candles.json is not there")
    patterns = json.loads(LIBRARY.read_text(encoding="utf-8"))["patterns"]
    known = {key: (trend, claim) for key, _, trend, claim, _ in PATTERNS}
    assert {p["key"] for p in patterns} == set(known)
    missed = [p["key"] for p in patterns if p["mark"][1] not in detect(rows([tuple(r) for r in p["rows"]]))[p["key"]]]
    assert missed == []
    assert [p["key"] for p in patterns if (p["needs_trend"], p["claims"]) != known[p["key"]]] == []


# --- the counts -------------------------------------------------------------------------------------

def test_the_counts_have_the_shape_of_the_contract():
    stats = candle_stats({(m, t): random_walk(500, i, s) for i, (m, t, s) in enumerate(
        (("BTC/EUR", "1h", 3600), ("ETH/EUR", "1h", 3600), ("BTC/EUR", "1d", 86400)))})
    assert len(stats) == 62 == len({(s["pattern"], s["timeframe"]) for s in stats})
    for s in stats:
        assert set(s) == {"pattern", "timeframe", "count", "mean_move", "baseline", "difference", "interval", "verdict", "why"} and 0 < len(s["why"]) <= 600
        assert s["count"] > 0 or s["mean_move"] is None
        assert s["verdict"] == "none" or (s["count"] >= 30 and s["interval"][0] >= 0)
    json.dumps(stats, allow_nan=False)


def test_a_pattern_that_always_works_is_seen_and_noise_is_not():
    """Hammers after a fall that are followed by a rise every time, among candles that go nowhere."""
    parts, rng = [], random.Random(5)
    for _ in range(60):
        jitter = [(o, h, low, c) for o, h, low, c in CALM * 3]
        after = [(100 + i, 101.5 + i, 99.8 + i, 101 + i + rng.uniform(-0.3, 0.3)) for i in range(AFTER)]
        parts += [jitter, FALL, [(99.5, 100.1, 97, 100)], after]
    by = {s["pattern"]: s for s in candle_stats({("BTC/EUR", "1h"): rows(*parts)})}
    assert by["hammer"]["count"] >= 60 and by["hammer"]["verdict"] == "strong_so_far" and by["hammer"]["mean_move"] > 0.03
    noise = [s for seed in range(6) for s in candle_stats({("BTC/EUR", "1h"): random_walk(1500, 50 + seed)})]
    assert not [s for s in noise if s["verdict"] == "strong_so_far"]


def test_a_claim_of_a_fall_counts_a_fall_as_right():
    falls = [(100 - i, 100.2 - i, 98.8 - i, 99 - i) for i in range(AFTER)]
    [stat] = [s for s in candle_stats({("BTC/EUR", "1h"): rows(CALM, RISE, [(100, 102.9, 99.2, 99.3)], falls, CALM)}) if s["pattern"] == "shooting_star"]
    assert stat["count"] == 1 and stat["mean_move"] == pytest.approx(0.05) and stat["interval"] is None and "Onder de 30" in stat["why"]
