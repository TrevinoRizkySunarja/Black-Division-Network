"""Runs the Desk once a minute, five seconds after the candle closed, inside the agents service.

One bad minute (Laravel down, a bug, a hanging request) is logged and never ends the loop: it waits 1, 2,
4 and then at most 5 minutes, and the Desk checks the stops of the missed minutes afterwards.
Run the service with one worker: every worker process would start its own desk on the same ledger.
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import httpx

from ...core.config import Settings
from ...core.laravel import LaravelClient
from .engine import Desk
from .feed import KrakenFeed
from .netguard import GuardedClient
from .news import NewsWatch

log = logging.getLogger(__name__)

AFTER_CLOSE = timedelta(seconds=5)  # gives Kraken time to finish the candle
MINUTE = timedelta(minutes=1)
MAX_BACKOFF = 5  # minutes
TICK_TIMEOUT = 120.0  # seconds
FAILING_AFTER = timedelta(minutes=15)  # longer than two rounds of the longest back-off


@dataclass
class LoopStatus:
    """What /health says about the desk. A loop that only fails is not "running"."""

    started: datetime = field(default_factory=lambda: datetime.now(UTC))
    last_ok: datetime | None = None

    def word(self, now: datetime | None = None) -> str:
        return "running" if (now or datetime.now(UTC)) - (self.last_ok or self.started) <= FAILING_AFTER else "failing"


def next_tick(now: datetime) -> datetime:
    """The first moment after `now` that is five seconds past a whole minute."""
    at = now.replace(second=0, microsecond=0) + AFTER_CLOSE
    return at if at > now else at + MINUTE


async def desk_loop(
    desk,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    tick_timeout: float = TICK_TIMEOUT,
    status: LoopStatus | None = None,
) -> None:
    failures = 0
    told: list[str] = []
    wait_until = next_tick(clock())
    while True:
        await sleep(max(0.0, (wait_until - clock()).total_seconds()))
        try:
            async with asyncio.timeout(tick_timeout):
                result = await desk.tick()
            failures = 0
            if status is not None:
                status.last_ok = clock()
            skipped = list(getattr(result, "skipped", []))
            for reason in skipped:
                if reason not in told:  # once, until it goes away
                    log.info("trading: %s", reason)
            told = skipped
        except Exception:  # not CancelledError: a shutdown still stops the loop at once
            failures += 1
            log.exception("trading tick failed (%d in a row)", failures)
        pause = min(MAX_BACKOFF, 2 ** min(failures - 1, 3)) if failures else 1
        wait_until = next_tick(clock()) + (pause - 1) * MINUTE


@asynccontextmanager
async def open_desk(settings: Settings) -> AsyncIterator[Desk]:
    """The desk with its own HTTP clients: one that can only read public market data, one for the ledger."""
    # trust_env=False: no login from a .netrc file and no proxy settings can end up on a market data call.
    async with httpx.AsyncClient(timeout=10, trust_env=False) as market, httpx.AsyncClient(timeout=10) as ledger:
        guard = GuardedClient(market, settings.trading_rss_feeds)
        yield Desk(
            LaravelClient(settings.laravel_url, settings.service_token, client=ledger),
            KrakenFeed(guard),
            NewsWatch(guard, settings.trading_rss_feeds, spike=settings.trading_spike_factor,
                      spike_window=timedelta(minutes=settings.trading_spike_minutes)),
            settings,
        )
