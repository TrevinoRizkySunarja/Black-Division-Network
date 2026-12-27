"""Once a day, next to the desk loop: fetch, run, and replace the set and the counts of the candle patterns in Laravel.

The desk's minute tick shares this event loop, so nothing here may block it: the sums run in two separate processes
that a thread waits for, and the few Kraken calls are spread out because the desk uses the same rate limit.
"""

import asyncio
import logging
import threading
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, time, timedelta

import httpx

from ....core.config import Settings
from ....core.laravel import LaravelClient
from ..candles import candle_stats
from ..feed import STOCK_TOKENS, KrakenFeed
from ..netguard import GuardedClient
from .data import fetch
from .run import run_all
from .simulate import Costs

log = logging.getLogger(__name__)

FIRST_DELAY = 180.0  # seconds after a start; the desk gets its first ticks in peace
DAILY_AT = time(0, 20)  # UTC, after the daily candle has closed
RETRY = 3600.0
WORKERS = 2
FETCH_PAUSE = 5.0


async def run_and_post(settings: Settings, workers: int | None = WORKERS, pause: float = FETCH_PAUSE, post: bool = True) -> list[dict]:
    costs = Costs(settings.trading_fee_rate, settings.trading_backtest_spread)
    async with httpx.AsyncClient(timeout=20, trust_env=False) as market:
        series = await fetch(KrakenFeed(GuardedClient(market, [])), [*settings.trading_pairs, *STOCK_TOKENS], pause=pause)
    stop = threading.Event()
    try:
        results = await asyncio.to_thread(run_all, series, costs, workers, stop)
    finally:
        stop.set()  # on a shutdown the thread ends by itself, within the time of one job
    if post:
        stats = await asyncio.to_thread(candle_stats, series)
        async with httpx.AsyncClient(timeout=10) as ledger:
            laravel = LaravelClient(settings.laravel_url, settings.service_token, client=ledger)
            await laravel.replace_lab(datetime.now(UTC), results)
            await laravel.replace_candle_stats(datetime.now(UTC), stats)
    return results


def until_next(now: datetime) -> float:
    at = datetime.combine(now.date(), DAILY_AT, UTC)
    return ((at if at > now else at + timedelta(days=1)) - now).total_seconds()


async def lab_loop(run_once: Callable[[], Awaitable[object]], clock: Callable[[], datetime] = lambda: datetime.now(UTC),
                   sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> None:
    """Shortly after the start, then every day. A failed run is logged and tried again an hour later."""
    pause = FIRST_DELAY
    while True:
        await sleep(pause)
        try:
            await run_once()
            log.info("strategy lab: the daily run is done")
            pause = until_next(clock())
        except Exception:  # not CancelledError: a shutdown still stops it at once
            log.exception("strategy lab: the daily run failed; trying again in an hour")
            pause = RETRY


async def daily_lab(settings: Settings) -> None:
    await lab_loop(lambda: run_and_post(settings))
