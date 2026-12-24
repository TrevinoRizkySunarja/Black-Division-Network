"""Compares versions of the price-jump rule ("tape is loud") over the downloaded history.

    python -m blackdivision.departments.trading.history --days 30
    python -m blackdivision.departments.trading.rule_study --days 30

The history is cut into blocks of a few days. Every block starts with a fresh EUR 10,000, so the blocks are
independent and run side by side. The first two thirds of the blocks choose the rule, the last third only
checks it. The choice is made on how long the desk is locked and on the drawdown, never on the profit: a
rule picked for its profit in one month is fitted to that month.
"""

import argparse
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from datetime import date

from .backtest import DISCLAIMER, run
from .desk_state import nl
from .history import last_days, load_cached

CURRENT = (3.0, 60)  # the rule at the time of the study (December 2026)
VARIANTS = [CURRENT, (3.0, 30), (3.0, 15), (4.0, 30), (4.0, 15), (5.0, 30), (5.0, 15), (6.0, 15), (8.0, 15)]
MAX_LOUD = 0.25  # locked at most a quarter of the time ...
MAX_EXTRA_DRAWDOWN = 0.01  # ... with a worst drawdown at most 1 percentage point deeper than the current rule


@dataclass(frozen=True)
class Outcome:
    variant: tuple[float, int]
    block: int
    minutes: int
    loud: int
    trades: int
    wins: int
    fees: float
    pnl: float
    drawdown: float


@dataclass(frozen=True)
class Summary:
    variant: tuple[float, int]
    loud: float
    trades: int
    wins: int
    fees: float
    pnl: float
    drawdown: float  # worst block


def simulate_block(job: tuple[tuple[float, int], int, list[date], float, float]) -> Outcome:
    variant, block, days, fee_rate, spread = job
    result = run(load_cached(days), fee_rate, spread, spike=variant[0], spike_minutes=variant[1])
    return Outcome(variant, block, result.minutes, result.loud_minutes, result.trades, sum(t.pnl > 0 for t in result.log),
                   result.fees, result.pnl, result.max_drawdown)


def summarise(outcomes: list[Outcome], blocks: set[int]) -> dict[tuple[float, int], Summary]:
    out = {}
    for variant in dict.fromkeys(o.variant for o in outcomes):
        rows = [o for o in outcomes if o.variant == variant and o.block in blocks]
        out[variant] = Summary(variant, sum(o.loud for o in rows) / sum(o.minutes for o in rows), sum(o.trades for o in rows),
                               sum(o.wins for o in rows), sum(o.fees for o in rows), sum(o.pnl for o in rows),
                               max(o.drawdown for o in rows))
    return out


def acceptable(candidate: Summary, current: Summary) -> bool:
    return candidate.loud <= MAX_LOUD and candidate.drawdown <= current.drawdown + MAX_EXTRA_DRAWDOWN


def choose(chosen_on: dict[tuple[float, int], Summary]) -> tuple[float, int] | None:
    """The strictest rule that passes: the one that still locks the desk the longest."""
    current = chosen_on[CURRENT]
    passing = [s for v, s in chosen_on.items() if v != CURRENT and acceptable(s, current)]
    return max(passing, key=lambda s: s.loud).variant if passing else None


def split(days: list[date], block_days: int) -> list[list[date]]:
    return [days[i:i + block_days] for i in range(0, len(days) - len(days) % block_days, block_days)]


def table(title: str, rows: dict[tuple[float, int], Summary]) -> list[str]:
    lines = [title, "| Regel | Op slot | Trades | Met winst | Fees | Resultaat | Diepste daling |", "| --- | --- | --- | --- | --- | --- | --- |"]
    for (spike, minutes), s in rows.items():
        name = f"{nl(spike, 0)}x, {minutes} min" + (" (oud)" if (spike, minutes) == CURRENT else "")
        lines.append(f"| {name} | {nl(s.loud * 100, 1)}% | {s.trades} | {s.wins} | EUR {nl(s.fees)} | EUR {nl(s.pnl)} | {nl(s.drawdown * 100)}% |")
    return lines + [""]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compare versions of the price-jump rule on downloaded history.")
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--end", type=date.fromisoformat, default=None, help="first day that is NOT used (default: today, UTC)")
    parser.add_argument("--block", type=int, default=2, help="days per independent block")
    parser.add_argument("--fee", type=float, default=0.0025)
    parser.add_argument("--spread", type=float, default=0.0005)
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 4) - 4))
    args = parser.parse_args(argv)
    days = last_days(args.days, args.end)
    blocks = split(days, args.block)
    load_cached(days)  # fails early when a day is missing
    jobs = [(v, i, b, args.fee, args.spread) for v in VARIANTS for i, b in enumerate(blocks)]
    with ProcessPoolExecutor(args.workers) as pool:
        outcomes = list(pool.map(simulate_block, jobs))
    cut = len(blocks) * 2 // 3
    first, last = summarise(outcomes, set(range(cut))), summarise(outcomes, set(range(cut, len(blocks))))
    print(f"{DISCLAIMER}. {blocks[0][0]} t/m {blocks[-1][-1]}, {len(blocks)} blokken van {args.block} dagen, "
          f"fee {nl(args.fee * 100, 2)}% per kant, spread {nl(args.spread * 100, 2)}%.\n")
    print("\n".join(table(f"Keuzeperiode ({blocks[0][0]} t/m {blocks[cut - 1][-1]})", first)
                    + table(f"Controleperiode ({blocks[cut][0]} t/m {blocks[-1][-1]})", last)))
    winner = choose(first)
    if winner is None:
        print("Geen versie voldoet; de regel blijft zoals hij is.")
        return 0
    held = acceptable(last[winner], last[CURRENT])
    print(f"Keuze: {nl(winner[0], 0)}x de mediaan, {winner[1]} minuten. Controleperiode: {'houdt stand' if held else 'houdt GEEN stand'}.")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
