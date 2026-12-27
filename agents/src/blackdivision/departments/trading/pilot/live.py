"""The Pilot in the agents service: every five minutes, next to the desk. Fake money; the only thing it reads is the public Kraken data.

One round: read settings and state from Laravel, fetch the candles that have closed, run the engine in a thread, send state and report
back. Laravel refuses the report when a person changed something in the meantime; then the work is dropped and the next round starts from
what is there. Nothing is kept here that matters: the state lives in Laravel, so a restart changes nothing.
"""

import asyncio
import logging
import threading
from collections.abc import Awaitable, Callable
from concurrent.futures import TimeoutError as NotYet
from datetime import UTC, datetime

import httpx

from ....core.config import Settings
from ....core.laravel import LaravelClient, PilotMoved
from ....core.llm import LLMProvider
from ..feed import FeedError, KrakenFeed
from ..lab.data import INTERVALS, check
from ..lab.simulate import Costs
from ..lab.walkforward import SECONDS
from ..netguard import GuardedClient
from .engine import Series, needed, new_state, step
from .mind import Mind
from .report import report
from .review import Answer
from .settings import PilotSettings

log = logging.getLogger(__name__)

EVERY = 300.0  # seconds between rounds
FIRST_DELAY = 45.0
ROUND_TIMEOUT = 900.0  # a round with Claude in it takes minutes at most
FETCH_PAUSE = 2.0  # the desk and the lab use the same public rate limit
AFTER_CLOSE = 5  # seconds Kraken gets to finish a candle
SIGN_OF_LIFE = 3600  # a report at least this often, also when nothing happened
FRESH = 36 * 3600  # Claude only looks back on what just ended; older reviews, after an outage, are written by the rules
CALLS = 2  # model calls per round


class PilotRound:
    def __init__(self, laravel: LaravelClient, feed: KrakenFeed, settings: Settings, llm: LLMProvider | None = None,
                 clock: Callable[[], float] = lambda: datetime.now(UTC).timestamp(), sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> None:
        self._laravel, self._feed, self._llm, self._clock, self._sleep = laravel, feed, llm, clock, sleep
        self._costs = Costs(settings.trading_fee_rate, settings.trading_backtest_spread)
        self._candles: Series = {}
        self._sent = 0.0

    async def run(self) -> str:
        """One round. The word it returns is for the log: off, same, moved or sent."""
        got = await self._laravel.pilot()
        if not got["running"]:
            return "off"
        settings, now = PilotSettings(**got["settings"]), int(self._clock())
        started = int(datetime.fromisoformat(got["started_at"]).timestamp()) if got.get("started_at") else None
        before = got["state"] or new_state(settings, now)
        candles = await self._closed(needed(before, settings), now)
        stop = threading.Event()
        try:
            after = await asyncio.to_thread(step, before, settings, candles, self._costs, started=started, decisions=got["decisions"],
                                            chooser=self._chooser(got.get("instructions"), now, stop))
        finally:
            stop.set()  # on a shutdown the thread does not wait for Claude
        if got["state"] == after and now - self._sent < SIGN_OF_LIFE:
            return "same"
        try:
            await self._laravel.put_pilot(got["revision"], after, report(after, settings))
        except PilotMoved:
            return "moved"
        self._sent = now
        return "sent"

    async def _closed(self, wanted: list[tuple[str, str]], now: int) -> Series:
        """Asks Kraken only for what has a new candle. A market that does not answer is left out; its candles come in later."""
        failed, asked = [], False
        for key in wanted:
            rows, width = self._candles.get(key), SECONDS[key[1]]
            if rows and now < rows[-1].ts + 2 * width + AFTER_CLOSE:
                continue
            if asked:
                await self._sleep(FETCH_PAUSE)
            asked = True
            try:
                self._candles[key] = check(await self._feed.ohlc(key[0], INTERVALS[key[1]]), f"{key[0]} {key[1]}")
            except FeedError as exc:
                failed.append(key)
                log.warning("pilot: no candles for %s %s (%s)", *key, exc)
        out = {key: self._candles[key] for key in wanted if key not in failed and self._candles.get(key)}
        if not out:
            raise FeedError("no market answered")
        return out

    def _chooser(self, wishes: str | None, now: int, stop: threading.Event):
        """The bridge from the engine's thread to Claude on the event loop. None without a model: then the rules decide."""
        if self._llm is None:
            return None
        mind, loop, calls = Mind(self._llm, wishes), asyncio.get_running_loop(), 0

        def choose(brief: dict) -> Answer | None:
            nonlocal calls
            if brief["at"] < now - FRESH or calls >= CALLS or stop.is_set():
                return None
            calls += 1
            waiting = asyncio.run_coroutine_threadsafe(mind.think(brief), loop)
            while not stop.is_set():
                try:
                    return waiting.result(timeout=0.25)
                except NotYet:
                    if waiting.done():
                        return None
                except Exception as exc:  # whatever it was, the rules can do this review
                    log.warning("pilot review: %s; the rules decide", type(exc).__name__)
                    return None
            waiting.cancel()
            return None

        return choose


async def pilot_loop(run_once: Callable[[], Awaitable[object]], sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
                     timeout: float = ROUND_TIMEOUT) -> None:
    """A failed round is logged and tried again five minutes later: the engine catches up by itself."""
    pause, last = FIRST_DELAY, None
    while True:
        await sleep(pause)
        pause = EVERY
        try:
            async with asyncio.timeout(timeout):
                word = await run_once()
            if word != last:
                log.info("pilot: %s", word)
            last = word
        except Exception:  # not CancelledError: a shutdown still stops it at once
            log.exception("pilot: this round failed; trying again in five minutes")


async def run_pilot(settings: Settings, llm: LLMProvider | None = None) -> None:
    """With its own HTTP clients: one that can only read public market data, one for Laravel."""
    async with httpx.AsyncClient(timeout=20, trust_env=False) as market, httpx.AsyncClient(timeout=10) as ledger:
        rounds = PilotRound(LaravelClient(settings.laravel_url, settings.service_token, client=ledger), KrakenFeed(GuardedClient(market, [])), settings,
                            llm if settings.llm_provider != "fake" else None)
        await pilot_loop(rounds.run)
