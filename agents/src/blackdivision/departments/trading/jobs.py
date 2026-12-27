"""Work somebody asked for in the portal: a trial run of the Pilot, or a test of one rule. Old public prices only.

The sums run in a separate process, so the chat and the desk never wait. Laravel owns the job; every step is reported there. Whatever
goes wrong becomes a failed job with a Dutch reason. The log carries the id and the kind of error, never the settings or a title.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from concurrent.futures import ProcessPoolExecutor
from typing import Literal, Protocol

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator, model_validator

from ...core.config import Settings
from ...core.laravel import RunGone
from .feed import MARKETS, FeedError, KrakenFeed
from .lab.data import Series, fetch_some, kind, timeframes
from .lab.report_text import report_text
from .lab.run import _polite
from .lab.simulate import Costs
from .lab.strategies import STRATEGIES
from .lab.walkforward import WINDOWS, Job, run_job
from .netguard import GuardedClient
from .pilot import trial
from .pilot.engine import new_state
from .pilot.report import report
from .pilot.settings import PilotSettings

log = logging.getLogger(__name__)

MOST = 2  # jobs at the same time
PARTS = 10  # of a trial, each with a sign of life
TIMEOUT = 1500.0  # seconds; Laravel gives up on a silent job after 30 minutes
REPORT_PAUSES = (1.0, 4.0)
ERRORS = {
    "feed": "Kraken gaf nu geen bruikbare koersen. Probeer het over een paar minuten opnieuw.",
    "short": "Er zijn te weinig oude candles om dit eerlijk te testen. Kies een andere markt of andere candles.",
    "timeout": "Dit duurde te lang en is gestopt. Kies minder markten of minder regels.",
    "stopped": "De agents-service is gestopt terwijl dit bezig was. Start het opnieuw.",
    "internal": "Er ging iets mis in de agents-service. Probeer het opnieuw.",
}

# The parameters a person may fill in for a test: (lowest, highest, whole numbers only).
WHOLE, PART = (2, 200, True), (0.5, 10.0, False)
RANGES = {"fast": WHOLE, "slow": WHOLE, "signal": WHOLE, "entry": WHOLE, "exit": WHOLE, "lookback": WHOLE, "rsi": WHOLE, "trend": WHOLE, "period": WHOLE,
          "low": (5, 50, True), "until": (2, 23, True), "after": (1, 50, True), "width": PART, "target_r": PART, "stop_atr": PART}


class Busy(Exception):
    """Two jobs are running already."""


class TestInput(BaseModel):
    __test__ = False  # not a pytest class
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    strategy: str
    market: str
    timeframe: Literal["15m", "1h", "4h", "1d"]
    side: Literal["long", "long_short"] = "long"
    params: dict[str, float] | None = Field(default=None, max_length=12)

    @field_validator("strategy", "market")
    @classmethod
    def _known(cls, value: str, info: ValidationInfo) -> str:
        if value not in (STRATEGIES if info.field_name == "strategy" else MARKETS):
            raise ValueError("unknown")
        return value

    @model_validator(mode="after")
    def _fits(self) -> "TestInput":
        if self.timeframe not in timeframes(self.market) or not STRATEGIES[self.strategy].sets(self.market, self.timeframe):
            raise ValueError("this rule or market has no candles of this length")
        if self.side == "long_short" and kind(self.market) == "stocks":
            raise ValueError("a stock token is long only")
        if self.params:
            if set(self.params) != set(STRATEGIES[self.strategy].grid[0]):
                raise ValueError("other parameters than this rule has")
            for name, value in self.params.items():
                low, high, whole = RANGES[name]
                if not low <= value <= high or (whole and value != int(value)):
                    raise ValueError(f"{name} is out of range")
            if self.params.get("fast", 0) >= self.params.get("slow", 1e9):
                raise ValueError("fast must be below slow")
        return self


class JobReports(Protocol):
    async def update_job(self, uuid: str, status: str, progress: float | None = None, result: dict | None = None, error: str | None = None) -> None: ...


class TradingJobs:
    def __init__(self, reports: JobReports, settings: Settings, load: Callable[[list[tuple[str, str]]], Awaitable[Series]] | None = None,
                 sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> None:
        self._reports = reports
        self._costs = Costs(settings.trading_fee_rate, settings.trading_backtest_spread)
        self._load = load or _from_kraken
        self._sleep = sleep
        self._active: dict[str, asyncio.Task] = {}
        self._closing = False

    def start(self, job_id: str, given: PilotSettings | TestInput) -> None:
        """Returns at once. The same job posted twice runs once."""
        if job_id in self._active:
            return
        if self._closing or len(self._active) >= MOST:
            raise Busy
        self._active[job_id] = task = asyncio.create_task(self._guarded(job_id, given), name=f"trading-job-{job_id}")
        task.add_done_callback(lambda _: self._active.pop(job_id, None))

    async def close(self) -> None:
        self._closing = True
        tasks = list(self._active.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def _guarded(self, job_id: str, given: PilotSettings | TestInput) -> None:
        reason = "internal"
        try:
            async with asyncio.timeout(TIMEOUT):
                result = await (self._trial(job_id, given) if isinstance(given, PilotSettings) else self._test(job_id, given))
                await self._tell(REPORT_PAUSES, job_id, "done", progress=1.0, result=result)
            return
        except RunGone:
            log.info("trading job %s was already ended in Laravel; stopped", job_id)
            return
        except asyncio.CancelledError:
            await self._failed(job_id, "stopped", ())
            raise
        except TooShort:
            reason = "short"
        except FeedError:
            reason = "feed"
        except TimeoutError:
            reason = "timeout"
        except Exception as exc:  # only the kind of error
            log.error("trading job %s stopped on %s", job_id, type(exc).__name__)
        await self._failed(job_id, reason, REPORT_PAUSES)

    async def _failed(self, job_id: str, reason: str, pauses: tuple[float, ...]) -> None:
        log.warning("trading job %s failed: %s", job_id, reason)
        try:
            async with asyncio.timeout(10):
                await self._tell(pauses, job_id, "failed", error=ERRORS[reason])
        except Exception as exc:  # Laravel marks a silent job as failed by itself
            log.warning("could not report the failure of trading job %s (%s)", job_id, type(exc).__name__)

    async def _trial(self, job_id: str, settings: PilotSettings) -> dict:
        await self._tell(REPORT_PAUSES, job_id, "running", progress=0.02)
        series = await self._load([(m, t) for m in settings.markets for t in trial.timeframes_for(m, settings)])
        try:
            start, ends = trial.moments(settings, series, PARTS)
        except FeedError as exc:
            raise TooShort from exc
        state = new_state(settings, start)
        with _process() as pool:
            for i, at in enumerate(ends):  # in parts, for the progress; the engine gives the same as in one go
                await self._tell((), job_id, "running", progress=round(0.2 + 0.75 * i / len(ends), 2))
                state = await asyncio.get_running_loop().run_in_executor(pool, trial.one_part, state, settings, series, at, self._costs)
        return report(state, settings)

    async def _test(self, job_id: str, given: TestInput) -> dict:
        await self._tell(REPORT_PAUSES, job_id, "running", progress=0.1)
        candles = (await self._load([(given.market, given.timeframe)]))[given.market, given.timeframe]
        if len(candles) <= sum(WINDOWS[given.timeframe]):
            raise TooShort
        tried = 1 if given.params else len(STRATEGIES[given.strategy].sets(given.market, given.timeframe))
        job = Job(given.strategy, given.market, given.timeframe, given.side, candles, self._costs, tried, given.params)
        with _process() as pool:
            await self._tell((), job_id, "running", progress=0.4)
            result = await asyncio.get_running_loop().run_in_executor(pool, run_job, job)
        return {**result, "report_text": report_text(result, self._costs, given.params is not None)}

    async def _tell(self, pauses: tuple[float, ...], job_id: str, status: str, **what) -> None:
        """A hiccup in Laravel must not throw away the work: try again on network errors and 5xx."""
        for pause in (*pauses, None):
            try:
                return await self._reports.update_job(job_id, status, **what)
            except httpx.HTTPError as exc:
                final = isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code < 500 and exc.response.status_code != 429
                if final or pause is None:
                    if status == "running" and not final:
                        return  # a missed sign of life is no reason to stop
                    raise
            await self._sleep(pause)


class TooShort(Exception):
    """Not enough candles for an honest test."""


class _process:
    """One worker process for one job. On a shutdown it is not waited for longer than its current part."""

    def __enter__(self) -> ProcessPoolExecutor:
        self._pool = ProcessPoolExecutor(1, initializer=_polite)
        return self._pool

    def __exit__(self, *_) -> None:
        self._pool.shutdown(wait=False, cancel_futures=True)


async def _from_kraken(wanted: list[tuple[str, str]]) -> Series:
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        return await fetch_some(KrakenFeed(GuardedClient(client, [])), wanted)
