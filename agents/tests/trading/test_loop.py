"""The minute loop: when it ticks, and that one bad minute never stops it."""

import asyncio
from datetime import UTC, datetime, timedelta

import pytest

from blackdivision.core.config import Settings
from blackdivision.departments.trading.engine import TickResult
from blackdivision.departments.trading.loop import LoopStatus, desk_loop, next_tick, open_desk

T = datetime(2026, 12, 22, 10, 0, 5, tzinfo=UTC)


class Clock:
    """Fake time: sleeping moves it forward, and the test ends after `limit` sleeps."""

    def __init__(self, start: datetime, limit: int) -> None:
        self.now = start
        self.limit = limit

    def __call__(self) -> datetime:
        return self.now

    async def sleep(self, seconds: float) -> None:
        if self.limit == 0:
            raise asyncio.CancelledError
        self.limit -= 1
        self.now += timedelta(seconds=seconds)


class FakeDesk:
    def __init__(self, clock: Clock, failing: int = 0) -> None:
        self.clock = clock
        self.failing = failing
        self.ticks: list[datetime] = []

    async def tick(self) -> None:
        self.ticks.append(self.clock.now)
        if len(self.ticks) <= self.failing:
            raise RuntimeError("Laravel is down")


async def _run(start: datetime, limit: int, failing: int = 0) -> list[datetime]:
    clock = Clock(start, limit)
    desk = FakeDesk(clock, failing)
    with pytest.raises(asyncio.CancelledError):
        await desk_loop(desk, clock=clock, sleep=clock.sleep)
    return desk.ticks


def test_next_tick_is_five_seconds_past_a_minute():
    assert next_tick(T - timedelta(seconds=3)) == T
    assert next_tick(T) == T + timedelta(minutes=1)
    assert next_tick(T + timedelta(seconds=40)) == T + timedelta(minutes=1)


async def test_loop_ticks_once_a_minute():
    assert await _run(T - timedelta(seconds=30), 3) == [T, T + timedelta(minutes=1), T + timedelta(minutes=2)]


async def test_loop_survives_errors_and_backs_off_up_to_five_minutes():
    ticks = await _run(T - timedelta(seconds=1), 8, failing=5)
    gaps = [(b - a) / timedelta(minutes=1) for a, b in zip(ticks, ticks[1:])]
    assert gaps == [1, 2, 4, 5, 5, 1, 1]  # and back to every minute after the first good tick


async def test_a_hanging_tick_is_cut_off():
    class Hanging:
        calls = 0

        async def tick(self) -> None:
            self.calls += 1
            await asyncio.Event().wait()

    clock = Clock(T, 2)
    desk = Hanging()
    with pytest.raises(asyncio.CancelledError):
        await desk_loop(desk, clock=clock, sleep=clock.sleep, tick_timeout=0.01)
    assert desk.calls == 2


async def test_loop_stops_when_cancelled():
    class Quick:
        async def tick(self) -> None:
            pass

    task = asyncio.create_task(desk_loop(Quick()))
    await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task


async def test_open_desk_wires_the_real_desk_without_any_credentials():
    async with open_desk(Settings(_env_file=None, service_token="s")) as desk:
        market_client = desk._feed._guard._client
        assert market_client.auth is None and market_client.trust_env is False  # no .netrc login either
        assert "x-service-token" not in market_client.headers and not market_client.follow_redirects
        assert desk._news.feeds == Settings(_env_file=None, service_token="s").trading_rss_feeds
    assert market_client.is_closed


async def test_the_live_desk_uses_the_spike_rule_from_the_settings():
    settings = Settings(service_token="x" * 40, trading_spike_factor=4.0, trading_spike_minutes=20)
    async with open_desk(settings) as desk:
        assert (desk._news.spike, desk._news.spike_window) == (4.0, timedelta(minutes=20))
        assert desk._news.window == timedelta(minutes=60)
    assert Settings(service_token="x" * 40).trading_spike_minutes == 30


async def test_the_loop_remembers_its_last_good_tick_and_logs_why_things_were_skipped(caplog):
    clock, status = Clock(T, 3), LoopStatus()

    class Desk(FakeDesk):
        async def tick(self):
            await super().tick()
            return TickResult(skipped=["entry BTC/EUR: Risk zegt nee, nieuws luid"])

    desk = Desk(clock, failing=0)
    caplog.set_level("INFO")
    with pytest.raises(asyncio.CancelledError):
        await desk_loop(desk, clock=clock, sleep=clock.sleep, status=status)
    assert status.last_ok == desk.ticks[-1]
    assert caplog.text.count("Risk zegt nee, nieuws luid") == 1  # said once, not every minute


def test_a_desk_that_keeps_failing_is_not_called_running():
    status = LoopStatus(started=T)
    assert status.word(T + timedelta(minutes=5)) == "running"
    assert status.word(T + timedelta(minutes=16)) == "failing"
    status.last_ok = T + timedelta(minutes=16)
    assert status.word(T + timedelta(minutes=20)) == "running"
