"""Candles for the lab: Kraken's public OHLC (720 per timeframe) through the desk's network guard, plus the cached
1-minute history when it is there."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from ..feed import PAIRS, FeedError, KrakenFeed, resample
from ..history import CACHE, load_day
from ..models import Candle

INTERVALS = {"1h": 60, "4h": 240, "1d": 1440}  # minutes; 30 days, 4 months and 2 years
Series = dict[tuple[str, str], list[Candle]]  # (pair, timeframe) -> candles


def check(candles: list[Candle], name: str) -> list[Candle]:
    """Refuses data that would make a result meaningless, instead of testing on it."""
    for before, c in zip([None, *candles], candles):
        if not 0 < c.low <= min(c.open, c.close) <= max(c.open, c.close) <= c.high:
            raise FeedError(f"{name}: impossible candle at {c.ts}")
        if before and c.ts <= before.ts:
            raise FeedError(f"{name}: candles are not in order at {c.ts}")
    return candles


def cached_minutes(pair: str, cache: Path = CACHE, today: date | None = None) -> list[Candle]:
    """The latest unbroken row of downloaded days, oldest first; empty when nothing was downloaded."""
    prefix = f"{PAIRS[pair]}-"
    days = sorted(date.fromisoformat(f.stem.removeprefix(prefix)) for f in Path(cache).glob(f"{prefix}*.csv"))
    days = [d for d in days if d < (today or datetime.now(UTC).date())]
    row: list[date] = []
    for day in reversed(days):
        if row and row[-1] - day != timedelta(days=1):
            break
        row.append(day)
    return [c for day in reversed(row) for c in load_day(cache, pair, day) or []]


def extend(candles: list[Candle], minutes: list[Candle]) -> list[Candle]:
    """Hourly candles from the cache in front of Kraken's own, when they join without a gap."""
    if not candles or not minutes:
        return candles
    older = [c for c in resample(minutes, 60) if c.ts < candles[0].ts]
    return older + candles if older and older[-1].ts + 3600 == candles[0].ts else candles


async def fetch(feed: KrakenFeed, pairs: list[str], cache: Path = CACHE, pause: float = 1.1,
                sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> Series:
    """One call at a time with a pause in between: the desk uses the same public rate limit."""
    out: Series = {}
    for pair in pairs:
        for name, interval in INTERVALS.items():
            if out:
                await sleep(pause)
            candles = await feed.ohlc(pair, interval)
            if name == "1h":
                candles = extend(candles, await asyncio.to_thread(cached_minutes, pair, cache))
            out[pair, name] = check(candles, f"{pair} {name}")
    return out
