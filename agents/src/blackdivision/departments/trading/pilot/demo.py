"""Twelve trial runs for the page on the site: risk x style x self-correction, on the same past prices.

    python -m blackdivision.departments.trading.pilot.demo        # writes web/src/trading3d/data/pilot-demo.json

Each run is shown as it came out, also when it lost. Nothing is chosen by hand; the lists are only cut to keep the page light.
"""

import argparse
import asyncio
import sys
from datetime import UTC, datetime
from pathlib import Path

from ..backtest import DISCLAIMER
from ..feed import MARKETS, FeedError
from ..lab.data import Series
from ..lab.plays import DATA, load, write
from ..lab.simulate import Costs
from ..lab.strategies import STRATEGIES
from .report import _thin
from .settings import RISK, PilotSettings
from .trial import run
from .words import pct, share

POINTS, TRADES, LOG = 120, 12, 12
RULES = tuple(k for k, s in STRATEGIES.items() if not s.timeframes)


def settings(risk: str, style: str, adjust: bool) -> PilotSettings:
    return PilotSettings(markets=MARKETS, style=style, strategies=RULES, adjust="auto" if adjust else "ask", review_every="week", **RISK[risk])


def trimmed(report: dict) -> dict:
    """Every review that changed something stays whole; of the others only the first point each way."""
    reviews = [r if r["changes"] else {**r, "good": r["good"][:1], "bad": r["bad"][:1]} for r in report["reviews"]]
    markets = [{**m, "price": m["price"] and round(m["price"], 2)} for m in report["markets"]]
    curve = [[t, round(a), round(b)] for t, a, b in _thin(report["equity_curve"], POINTS)]
    return {**report, "markets": markets, "reviews": reviews, "trades": report["trades"][-TRADES:], "log": report["log"][-LOG:], "equity_curve": curve}


def runs(series: Series, costs: Costs = Costs()) -> list[dict]:
    return [{"risk": risk, "style": style, "adjust": adjust, "report": trimmed(run(settings(risk, style, adjust), series, costs))}
            for risk in RISK for style in ("swing", "position") for adjust in (True, False)]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write the trial runs for the site.")
    parser.add_argument("--out", type=Path, default=DATA / "pilot-demo.json")
    args = parser.parse_args(argv)
    try:
        rows = runs(asyncio.run(load()))
    except FeedError as exc:
        print(f"Geen proefritten gemaakt: {exc}", file=sys.stderr)
        return 1
    size = write(args.out, {"made_at": datetime.now(UTC).isoformat(timespec="seconds"), "disclaimer": DISCLAIMER, "runs": rows})
    for r in rows:
        x = r["report"]
        changes = [c["kind"] for v in x["reviews"] for c in v["changes"]]
        print(f"{r['risk']:12} {r['style']:9} {'stelt bij' if r['adjust'] else 'alleen voorstellen':18} {x['from']} tot {x['to']}  {pct(x['net_return']):>8}  "
              f"vasthouden {pct(x['benchmark_return']):>8}  daling {share(x['max_drawdown'])}  {x['trades_count']} trades  {x['status']}  {changes}")
    print(f"{len(rows)} proefritten, {size // 1000} kB: {args.out}")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
