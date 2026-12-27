"""Tests the lab on random walks, where every "discovery" is false by construction, and on a planted edge.

    python -m blackdivision.departments.trading.lab.calibrate --seeds 400
"""

import argparse
import os
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

from ..desk_state import nl
from ..feed import MARKETS, PAIRS
from .data import timeframes
from .evidence import MIN_TRADES
from .simulate import Costs
from .strategies import STRATEGIES
from .synthetic import planted_trend, random_walk
from .walkforward import Job, run_job

TRIED = sum(len(s.sets(m, t)) * (2 if m in PAIRS else 1) for s in STRATEGIES.values() for m in MARKETS for t in timeframes(m))  # as in a normal run
CASES = {
    "720 candles, met kosten": (random_walk, 720, Costs()),
    "720 candles, zonder kosten": (random_walk, 720, Costs(0.0, 0.0)),
    "3000 candles, met kosten": (random_walk, 3000, Costs()),
    "3000 candles, zonder kosten": (random_walk, 3000, Costs(0.0, 0.0)),
    "ingebouwde trend, 3000 candles, met kosten": (planted_trend, 3000, Costs()),
}


def one(job: tuple[str, int]) -> list[tuple[str, str, int]]:
    case, seed = job
    make, count, costs = CASES[case]
    candles = make(count, seed)
    out = []
    for key in STRATEGIES:
        r = run_job(Job(key, f"SEED{seed}/EUR", "1h", "long_short" if seed % 2 else "long", candles, costs, TRIED))
        out.append((key, r["verdict"], r["trades"]))
    return out


def summary(rows: list[tuple[str, str, int]]) -> dict[str, float]:
    count = Counter(v for _, v, _ in rows)
    judged = [v for _, v, trades in rows if trades >= MIN_TRADES]
    return {"runs": len(rows), "none": count["none"] / len(rows), "weak": count["weak"] / len(rows), "strong": count["strong_so_far"] / len(rows),
            "judged": len(judged), "judged_false": sum(v != "none" for v in judged) / len(judged) if judged else 0.0}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Measure how often the lab finds something that is not there.")
    parser.add_argument("--seeds", type=int, default=400)
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 4) - 2))
    args = parser.parse_args(argv)
    print("| Reeks | Tests | Geen | Zwak | Sterk | Met 30+ trades | Daarvan niet 'geen' |\n| --- | --- | --- | --- | --- | --- | --- |")
    with ProcessPoolExecutor(args.workers) as pool:
        for case in CASES:
            rows = [row for part in pool.map(one, [(case, seed) for seed in range(args.seeds)], chunksize=4) for row in part]
            groups = {case: rows} if CASES[case][0] is random_walk else {
                f"{case}: {STRATEGIES[key].name}": [r for r in rows if r[0] == key] for key in STRATEGIES}
            for name, part in groups.items():
                s = summary(part)
                print(f"| {name} | {s['runs']} | {nl(s['none'] * 100, 2)}% | {nl(s['weak'] * 100, 2)}% | {nl(s['strong'] * 100, 2)}% | "
                      f"{s['judged']} | {nl(s['judged_false'] * 100, 2)}% |", flush=True)
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
