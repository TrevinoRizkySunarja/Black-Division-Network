"""Runs every strategy on every market, timeframe and side, in parallel processes, and prints what came out."""

import os
import threading
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from datetime import UTC, datetime

from ..backtest import DISCLAIMER
from ..desk_state import nl
from .data import Series, kind
from .evidence import VERDICTS
from .simulate import Costs
from .strategies import STRATEGIES
from .walkforward import WINDOWS, Job, run_job

SIDES = ("long", "long_short")
SIDE_NAMES = {"long": "long", "long_short": "long/short (gesimuleerd)"}


class Stopped(Exception):
    """The service is shutting down."""


def jobs(series: Series, costs: Costs) -> list[Job]:
    """`tried` counts every parameter set on every market, timeframe and side of this run: the strictest reading."""
    work = [(s, pair, timeframe, side, candles)
            for (pair, timeframe), candles in series.items() if len(candles) > sum(WINDOWS[timeframe])
            for s in STRATEGIES.values() if s.sets(pair, timeframe)
            for side in (SIDES if kind(pair) == "crypto" else SIDES[:1])]  # the tokens are long only
    tried = sum(len(s.sets(pair, timeframe)) for s, pair, timeframe, *_ in work)
    return [Job(s.key, pair, timeframe, side, candles, costs, tried) for s, pair, timeframe, side, candles in work]


def _polite() -> None:
    if hasattr(os, "nice"):
        os.nice(10)


def run_all(series: Series, costs: Costs, workers: int | None = None, stop: threading.Event | None = None) -> list[dict]:
    """Blocks until everything is done (the service calls it from a thread). `stop` ends it within a job's time."""
    work = jobs(series, costs)
    pool = ProcessPoolExecutor(workers or max(1, (os.cpu_count() or 2) - 2), initializer=_polite)
    try:
        futures = [pool.submit(run_job, job) for job in work]
        left = set(futures)
        while left:
            if stop is not None and stop.is_set():
                raise Stopped
            done, left = wait(left, timeout=0.5, return_when=FIRST_COMPLETED)
            for f in done:
                f.result()  # a broken job stops the run at once
        return [f.result() for f in futures]
    finally:
        pool.shutdown(wait=True, cancel_futures=True)


def _pct(value: float, digits: int = 1) -> str:
    return nl(value * 100, digits) + "%"


def table(results: list[dict]) -> str:
    lines = ["| Regel | Markt | Candle | Kant | Trades | Netto | Vasthouden | Diepste daling | Gem. trade (90%-marge) | Oordeel |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for r in results:
        mean = "geen" if r["mean_trade"] is None else _pct(r["mean_trade"], 2)
        margin = f" ({_pct(r['interval'][0], 2)} tot {_pct(r['interval'][1], 2)})" if r["interval"] else ""
        lines.append(f"| {r['name']} | {r['pair']} | {r['timeframe']} | {SIDE_NAMES[r['side']]} | {r['trades']} | {_pct(r['net_return'])} | "
                     f"{_pct(r['benchmark_return'])} | {_pct(r['max_drawdown'])} | {mean}{margin} | "
                     f"{VERDICTS[r['verdict']]} |")
    return "\n".join(lines)


def report(results: list[dict], costs: Costs, tried: int, title: str = "Strategielab") -> str:
    count = {v: sum(r["verdict"] == v for r in results) for v in VERDICTS}
    beaten = sum(r["net_return"] > r["benchmark_return"] for r in results)
    lines = [f"{title}, {datetime.now(UTC):%Y-%m-%d %H:%M} UTC. {DISCLAIMER}.",
             f"Fee {_pct(costs.fee, 2)} per kant, spread {_pct(costs.spread, 2)}. {tried} combinaties geprobeerd; alleen ongeziene periodes tellen.",
             "", table(results), "", "Oordeel: " + ", ".join(f"{VERDICTS[v]} {n}" for v, n in count.items()) + ".",
             f"Meer dan kopen en vasthouden: {beaten} van {len(results)}. Winst na kosten: {sum(r['net_return'] > 0 for r in results)} van {len(results)}."]
    lines += [f"- {r['name']}, {r['pair']} {r['timeframe']}, {SIDE_NAMES[r['side']]}: {r['why']}" for r in results if r["verdict"] != "none"]
    return "\n".join(lines)
