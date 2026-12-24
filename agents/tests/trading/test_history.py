"""The long backtest history: 1-minute candles rebuilt from Kraken's public trades, cached per UTC day."""

from datetime import UTC, date, datetime

import pytest

from blackdivision.departments.trading.feed import FeedError
from blackdivision.departments.trading.history import DayBuilder, fetch_days, load_day

DAY = date(2026, 12, 1)
D0 = int(datetime(2026, 12, 1, tzinfo=UTC).timestamp())


def _trade(price: float, volume: float, at: float) -> list:
    return [f"{price}", f"{volume}", at, "b", "l", "", 1]


class FakeGuard:
    """Kraken's Trades endpoint: returns trades after `since` (ns), `page` at a time, plus `last`."""

    def __init__(self, trades: list[list], page: int = 2, errors: int = 0) -> None:
        self.trades, self.page, self.errors, self.calls = trades, page, errors, []

    async def get_json(self, url: str, params: dict) -> dict:
        self.calls.append((url, dict(params)))
        if self.errors:
            self.errors -= 1
            return {"error": ["EGeneral:Too many requests"]}
        since = int(params["since"]) / 1e9
        rows = [t for t in self.trades if t[2] > since][: self.page]
        last = int(rows[-1][2] * 1e9) if rows else int(params["since"])
        return {"error": [], "result": {"XXBTZEUR": rows, "last": str(last)}}


async def _no_sleep(_seconds: float) -> None:
    return None


def test_builds_ohlcv_per_minute():
    b = DayBuilder(DAY)
    for t in (_trade(100, 1, D0 + 1), _trade(103, 2, D0 + 20), _trade(99, 1, D0 + 40), _trade(101, 1, D0 + 59)):
        b.add(float(t[0]), float(t[1]), t[2])
    first = b.candles()[0]
    assert (first.ts, first.open, first.high, first.low, first.close, first.volume) == (D0, 100, 103, 99, 101, 5)


def test_a_minute_without_trades_repeats_the_close_with_zero_volume():
    b = DayBuilder(DAY)
    b.add(100, 1, D0 + 1)
    b.add(105, 1, D0 + 181)
    candles = b.candles()
    assert len(candles) == 1440
    assert (candles[1].open, candles[1].high, candles[1].low, candles[1].close, candles[1].volume) == (100, 100, 100, 100, 0)
    assert candles[3].close == 105 and candles[-1].close == 105


async def test_pages_through_trades_and_caches_the_day(tmp_path):
    guard = FakeGuard([_trade(100 + i, 1, D0 + 60 * i + 1) for i in range(5)] + [_trade(1, 1, D0 + 86400 + 5)])
    got = await fetch_days(guard, "BTC/EUR", [DAY], tmp_path, sleep=_no_sleep)
    assert [c.close for c in got[:5]] == [100, 101, 102, 103, 104]
    assert got[-1].close == 104, "a trade of the next day must not leak in"
    assert load_day(tmp_path, "BTC/EUR", DAY) == got
    calls = len(guard.calls)
    assert await fetch_days(guard, "BTC/EUR", [DAY], tmp_path, sleep=_no_sleep) == got
    assert len(guard.calls) == calls, "a cached day is not downloaded again"


async def test_only_the_public_trades_endpoint_is_called(tmp_path):
    guard = FakeGuard([_trade(100, 1, D0 + 1), _trade(100, 1, D0 + 86401)])
    await fetch_days(guard, "BTC/EUR", [DAY], tmp_path, sleep=_no_sleep)
    assert {url for url, _ in guard.calls} == {"https://api.kraken.com/0/public/Trades"}


async def test_rate_limit_waits_and_retries(tmp_path):
    waits = []

    async def sleep(seconds: float) -> None:
        waits.append(seconds)

    guard = FakeGuard([_trade(100, 1, D0 + 1), _trade(100, 1, D0 + 86401)], errors=2)
    got = await fetch_days(guard, "BTC/EUR", [DAY], tmp_path, sleep=sleep)
    assert got[0].close == 100
    assert max(waits) >= 10


async def test_an_unfinished_day_is_refused(tmp_path):
    guard = FakeGuard([_trade(100, 1, D0 + 1)])  # no trade after midnight: the day is not over
    with pytest.raises(FeedError):
        await fetch_days(guard, "BTC/EUR", [DAY], tmp_path, sleep=_no_sleep)
    assert load_day(tmp_path, "BTC/EUR", DAY) is None
