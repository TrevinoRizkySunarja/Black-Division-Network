"""Fetch, run and print the strategy lab; --post also replaces the set in Laravel."""

import argparse
import asyncio
import os
import sys

import httpx
from pydantic import ValidationError

from ....core.config import Settings, get_settings
from ..backtest import DISCLAIMER
from ..feed import FeedError, resample
from .data import cached_minutes
from .run import jobs, report, run_all
from .service import run_and_post
from .simulate import Costs


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m blackdivision.departments.trading.lab",
                                     description="Test trading rules on candles they have not seen. Paper only.")
    parser.add_argument("--post", action="store_true", help="also replace the set in Laravel (needs SERVICE_TOKEN)")
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 4) - 2))
    parser.add_argument("--minutes", action="store_true",
                        help="also test 5-minute candles from the downloaded 1-minute history (printed, never posted)")
    parser.add_argument("--fee", type=float, help="another fee per side in percent, such as 0.8 (printed, never posted)")
    args = parser.parse_args(argv)
    if args.fee is not None and (args.post or not 0 <= args.fee <= 5):
        parser.error("--fee is a percentage from 0 to 5 and does not go together with --post")
    try:
        # Without --post nothing goes to Laravel, so the token only has to pass validation.
        settings = get_settings() if args.post else Settings(service_token="lab-does-not-post-so-this-is-unused")
    except ValidationError:
        print("SERVICE_TOKEN ontbreekt of is niet geldig (agents/.env); zonder --post is hij niet nodig.", file=sys.stderr)
        return 1
    if args.fee is not None:
        settings = settings.model_copy(update={"trading_fee_rate": args.fee / 100})
    costs = Costs(settings.trading_fee_rate, settings.trading_backtest_spread)
    try:
        results = asyncio.run(run_and_post(settings, args.workers, pause=1.1, post=args.post))
    except FeedError as exc:
        print(f"Geen koersdata van Kraken: {exc}", file=sys.stderr)
        return 1
    except httpx.HTTPError as exc:
        print(f"De resultaten konden niet naar Laravel: {type(exc).__name__}", file=sys.stderr)
        return 1
    print(report(results, costs, sum(r["combinations"] for r in results)))
    if args.post:
        print("\nDe set in Laravel is vervangen.")
    if args.minutes:
        series = {(pair, "5m"): candles for pair in settings.trading_pairs if (candles := resample(cached_minutes(pair), 5))}
        todo = jobs(series, costs)  # empty as well when the history is too short to test on
        if not todo:
            print("\nGeen (of te weinig) gedownloade minuten; draai eerst python -m blackdivision.departments.trading.history --days 30.")
        else:
            extra = run_all(series, costs, args.workers)
            print("\n" + report(extra, costs, todo[0].tried, "Extra: 5 minuten, uit de gedownloade geschiedenis"))
    print(f"\n{DISCLAIMER}. Een test op oude koersen belooft niets over nieuwe.")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
