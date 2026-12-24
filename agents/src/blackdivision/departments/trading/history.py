"""Longer price history for the backtest. Kraken's OHLC call only goes back 720 minutes, so this rebuilds
1-minute candles from the public Trades endpoint and caches them per UTC day (agents/data/candles).

    python -m blackdivision.departments.trading.history --days 30

Read-only public data through the same GuardedClient as the live desk. No account, no key.
"""

import argparse
import asyncio
import csv
import sys
from collections.abc import Awaitable, Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx

from .feed import KRAKEN, PAIRS, FeedError
from .models import Candle
from .netguard import GuardedClient

CACHE = Path(__file__).resolve().parents[4] / "data" / "candles"
PAUSE = 1.1  # seconds between calls; Kraken's public limit is about one per second
BACKOFF = 15.0
MAX_RETRIES = 8


def _start(day: date) -> int:
    return int(datetime(day.year, day.month, day.day, tzinfo=UTC).timestamp())


class DayBuilder:
    """One UTC day of trades, folded into 1440 candles."""

    def __init__(self, day: date) -> None:
        self.start = _start(day)
        self._rows: dict[int, list[float]] = {}

    def add(self, price: float, volume: float, at: float) -> None:
        minute = int(at - self.start) // 60
        row = self._rows.get(minute)
        if row is None:
            self._rows[minute] = [price, price, price, price, volume]
            return
        row[1] = max(row[1], price)
        row[2] = min(row[2], price)
        row[3] = price
        row[4] += volume

    def candles(self) -> list[Candle]:
        """A minute without trades repeats the last close with volume 0, as Kraken's own candles do."""
        if not self._rows:
            return []
        out, close = [], self._rows[min(self._rows)][0]
        for minute in range(1440):
            o, h, low, c, v = self._rows.get(minute, [close, close, close, close, 0.0])
            out.append(Candle(self.start + minute * 60, o, h, low, c, v))
            close = c
        return out


def _file(cache: Path, pair: str, day: date) -> Path:
    return Path(cache) / f"{PAIRS[pair]}-{day.isoformat()}.csv"


def load_day(cache: Path, pair: str, day: date) -> list[Candle] | None:
    path = _file(cache, pair, day)
    if not path.exists():
        return None
    with path.open(newline="", encoding="utf-8") as f:
        return [Candle(int(r[0]), *map(float, r[1:6])) for r in csv.reader(f)]


def _save(cache: Path, pair: str, day: date, candles: list[Candle]) -> None:
    path = _file(cache, pair, day)
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    with partial.open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([c.ts, repr(c.open), repr(c.high), repr(c.low), repr(c.close), repr(c.volume)] for c in candles)
    partial.replace(path)  # a half-written day never counts as cached


async def _page(guard, pair: str, since: int, sleep: Callable[[float], Awaitable[None]]) -> tuple[list, int]:
    for attempt in range(MAX_RETRIES):
        try:
            body = await guard.get_json(f"{KRAKEN}Trades", params={"pair": PAIRS[pair], "since": str(since), "count": 1000})
            errors = [str(e) for e in body.get("error") or []]
        except (httpx.HTTPError, ValueError) as exc:
            errors = [f"Too many requests or no connection: {exc}"]
            body = {}
        if not errors:
            result = body["result"]
            rows = next(v for k, v in result.items() if k != "last")
            return rows, int(result["last"])
        if not any("Too many" in e or "Unavailable" in e or "Busy" in e for e in errors):
            raise FeedError("; ".join(errors))
        await sleep(BACKOFF * (attempt + 1))
    raise FeedError(f"Kraken Trades kept refusing: {errors}")


async def _fetch_day(guard, pair: str, day: date, sleep: Callable[[float], Awaitable[None]]) -> list[Candle]:
    builder, end = DayBuilder(day), _start(day) + 86400
    since = _start(day) * 10**9 - 1
    while True:
        rows, last = await _page(guard, pair, since, sleep)
        for r in rows:
            if float(r[2]) >= end:
                return builder.candles()
            builder.add(float(r[0]), float(r[1]), float(r[2]))
        if not rows or last <= since:
            raise FeedError(f"{pair} {day}: the trades stop before midnight, so the day is not complete")
        since = last
        await sleep(PAUSE)


async def fetch_days(guard, pair: str, days: list[date], cache: Path = CACHE,
                     sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
                     progress: Callable[[str], None] | None = None) -> list[Candle]:
    out: list[Candle] = []
    for day in days:
        candles = load_day(cache, pair, day)
        if candles is None:
            candles = await _fetch_day(guard, pair, day, sleep)
            _save(cache, pair, day, candles)
            if progress:
                progress(f"{pair} {day}: {len(candles)} candles")
            await sleep(PAUSE)
        out += candles
    return out


def last_days(count: int, today: date | None = None) -> list[date]:
    """The last `count` finished UTC days, oldest first."""
    today = today or datetime.now(UTC).date()
    return [today - timedelta(days=n) for n in range(count, 0, -1)]


def load_cached(days: list[date], pairs: list[str] | None = None, cache: Path = CACHE) -> dict[str, list[Candle]]:
    out = {}
    for pair in pairs or list(PAIRS):
        rows = [load_day(cache, pair, d) for d in days]
        missing = [str(d) for d, r in zip(days, rows, strict=True) if r is None]
        if missing:
            raise FeedError(f"{pair}: not downloaded yet: {', '.join(missing)}")
        out[pair] = [c for r in rows for c in r]
    return out


async def _download(days: list[date], pairs: list[str]) -> None:
    async with httpx.AsyncClient(timeout=30, trust_env=False) as client:
        guard = GuardedClient(client, [])
        for pair in pairs:
            await fetch_days(guard, pair, days, progress=lambda line: print(line, flush=True))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Download 1-minute history for the backtest (public Kraken trades).")
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--pair", action="append", choices=sorted(PAIRS))
    args = parser.parse_args(argv)
    try:
        asyncio.run(_download(last_days(args.days), args.pair or list(PAIRS)))
    except FeedError as exc:
        print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
