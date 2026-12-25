"""How sure are we? A block bootstrap for the average trade, a correction for everything that was tried, and the
fixed verdict rules of the design.
"""

import random
import statistics
from dataclasses import dataclass
from math import ceil
from statistics import NormalDist

MIN_TRADES = 30
RESAMPLES = 2000
LEVEL = 0.05  # one side of the 90% interval, and the chance of one false "strong" in a whole run

VERDICTS = {"none": "Geen bewijs", "weak": "Zwak bewijs", "strong_so_far": "Tot nu toe sterk bewijs"}


@dataclass(frozen=True)
class Interval:
    mean: float
    low: float
    high: float
    error: float  # bootstrap standard error of the mean


def block_bootstrap(values: list[float], seed: str, resamples: int = RESAMPLES) -> Interval:
    """90% interval of the mean. Whole blocks of consecutive trades are drawn (circular, length n^(1/3)), so a run of
    good or bad trades stays together. The seed makes a result repeatable."""
    n = len(values)
    if n == 0:
        return Interval(0.0, 0.0, 0.0, 0.0)
    size = max(1, round(n ** (1 / 3)))
    sums = [0.0]
    for v in [*values, *values[:size]]:
        sums.append(sums[-1] + v)
    blocks = [sums[i + size] - sums[i] for i in range(n)]
    count, rng = ceil(n / size), random.Random(seed)
    means = sorted(sum(rng.choices(blocks, k=count)) / (count * size) for _ in range(resamples))
    return Interval(statistics.fmean(values), means[int(LEVEL * resamples)], means[ceil((1 - LEVEL) * resamples) - 1],
                    statistics.pstdev(means))


def t_quantile(p: float, df: int) -> float:
    """Student t, from the normal quantile (Cornish-Fisher expansion); within 1% from 29 degrees of freedom."""
    z = NormalDist().inv_cdf(p)
    return (z + (z**3 + z) / (4 * df) + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * df**2)
            + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * df**3))


def corrected_low(interval: Interval, trades: int, tried: int) -> float:
    """Lower bound of the average trade after Bonferroni: the 5% is shared by every combination that was tried."""
    if trades < 2:
        return min(interval.low, 0.0)
    return interval.mean - t_quantile(1 - LEVEL / max(tried, 1), trades - 1) * interval.error


@dataclass(frozen=True)
class Half:
    mean_trade: float
    sharpe: float
    benchmark_sharpe: float

    @property
    def holds(self) -> bool:
        return self.mean_trade > 0 and self.sharpe > self.benchmark_sharpe


def _pct(value: float) -> str:
    return f"{value * 100:.2f}".replace(".", ",") + "%"


def judge(trades: int, interval: Interval, tried: int, sharpe: float, benchmark_sharpe: float, halves: list[Half]) -> tuple[str, str]:
    """The verdict and one Dutch sentence that says why."""
    if trades < MIN_TRADES:
        return "none", (f"Maar {trades} trade{'' if trades == 1 else 's'} in de ongeziene periode; "
                        f"onder de {MIN_TRADES} valt er niets te zeggen.")
    if interval.low <= 0:
        if interval.high < 0:
            return "none", f"De gemiddelde trade verliest {_pct(-interval.mean)} na kosten, en ook de bovenkant van de marge ligt onder nul."
        return "none", (f"De gemiddelde trade ligt ergens tussen {_pct(interval.low)} en {_pct(interval.high)}; "
                        "nul zit daarbij, dus dit kan toeval zijn.")
    if corrected_low(interval, trades, tried) <= 0:
        return "weak", f"Boven nul, maar niet meer als je meetelt dat er {tried} combinaties zijn geprobeerd."
    if sharpe <= benchmark_sharpe:
        return "weak", "Boven nul, maar kopen en vasthouden gaf meer rendement voor hetzelfde risico."
    if not all(h.holds for h in halves):
        return "weak", "Boven nul over het geheel, maar niet in beide helften van de test."
    return "strong_so_far", (f"Boven nul in beide helften, ook na correctie voor {tried} combinaties, en beter dan vasthouden; "
                             "dat zegt nog niets over morgen.")
