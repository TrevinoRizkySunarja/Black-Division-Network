
import random

import pytest

from blackdivision.departments.trading.lab.evidence import (Half, Interval, block_bootstrap, corrected_low, judge,
                                                            t_quantile)

GOOD = [Half(0.01, 2.0, 1.0), Half(0.01, 2.0, 1.0)]


def _trades(rng: random.Random, n: int = 40, mean: float = 0.0) -> list[float]:
    return [rng.gauss(mean, 0.02) for _ in range(n)]


def test_the_interval_is_repeatable_and_holds_the_true_mean_about_nine_times_in_ten():
    rng = random.Random(1)
    assert block_bootstrap([0.1, -0.2, 0.3], "a") == block_bootstrap([0.1, -0.2, 0.3], "a")
    hits = 0
    for k in range(400):
        i = block_bootstrap(_trades(rng, 60, 0.01), str(k), resamples=400)
        hits += i.low <= 0.01 <= i.high
    assert 0.82 <= hits / 400 <= 0.95


def test_blocks_keep_streaks_together():
    """Trades that come in streaks carry less information than their number suggests: the interval must be wider."""
    rng = random.Random(2)
    streaks = [v for _ in range(40) for v in [rng.choice((-0.02, 0.02))] * 5]
    shuffled = rng.sample(streaks, len(streaks))
    assert block_bootstrap(streaks, "s").error > 1.4 * block_bootstrap(shuffled, "s").error


def test_the_t_quantile_matches_the_tables():
    for p, df, expected in ((0.95, 29, 1.6991), (0.975, 29, 2.0452), (0.999, 29, 3.3962), (0.9995, 60, 3.4602)):
        assert t_quantile(p, df) == pytest.approx(expected, rel=0.01)


def test_the_correction_removes_the_lucky_ones():
    """40 studies of 100 worthless rules each. Without correction nearly every study "finds" something."""
    rng, fooled, fooled_after = random.Random(3), 0, 0
    for study in range(40):
        found = found_after = False
        for rule in range(100):
            nets = _trades(rng)
            i = block_bootstrap(nets, f"{study}-{rule}", resamples=200)
            found |= i.low > 0
            found_after |= corrected_low(i, len(nets), tried=100) > 0
        fooled += found
        fooled_after += found_after
    assert fooled >= 38
    assert fooled_after <= 8


def test_more_combinations_ask_for_more_evidence():
    nets = _trades(random.Random(4), 60, 0.008)
    i = block_bootstrap(nets, "x")
    bounds = [corrected_low(i, 60, tried) for tried in (1, 10, 100, 1000)]
    assert bounds == sorted(bounds, reverse=True)
    assert bounds[0] == pytest.approx(i.low, abs=0.0015)  # one try: (almost) the plain interval
    real = _trades(random.Random(4), 60, 0.03)
    assert corrected_low(block_bootstrap(real, "x"), 60, 1000) > 0  # a large edge survives


def test_the_verdict_rules():
    clear = Interval(0.01, 0.008, 0.012, 0.0012)
    assert judge(29, clear, 1, 3, 1, GOOD)[0] == "none"
    assert judge(40, Interval(0.01, -0.001, 0.02, 0.006), 1, 3, 1, GOOD)[0] == "none"
    assert judge(40, Interval(0.01, 0.0, 0.02, 0.006), 1, 3, 1, GOOD)[0] == "none"
    assert judge(40, Interval(0.01, 0.001, 0.02, 0.0055), 500, 3, 1, GOOD)[0] == "weak"
    assert judge(40, clear, 500, 1, 1, GOOD)[0] == "weak"
    assert judge(40, clear, 500, 3, 1, [GOOD[0], Half(-0.001, 2, 1)])[0] == "weak"
    assert judge(40, clear, 500, 3, 1, [GOOD[0], Half(0.01, 0.5, 1)])[0] == "weak"
    assert judge(40, clear, 500, 3, 1, GOOD)[0] == "strong_so_far"


def test_the_reason_is_one_dutch_sentence_without_a_promise():
    clear = Interval(0.01, 0.008, 0.012, 0.0012)
    lost = Interval(-0.01, -0.02, -0.005, 0.003)
    for args in ((1, clear), (40, lost), (40, Interval(0.0, -0.01, 0.01, 0.01)), (40, clear)):
        why = judge(args[0], args[1], 500, 3, 1, GOOD)[1]
        assert why.endswith(".") and why.count(". ") == 0
        assert not any(word in why.lower() for word in ("gegarandeerd", "zeker winst", "koop nu", "advies"))
    assert "1 trade in" in judge(1, clear, 1, 3, 1, GOOD)[1]
