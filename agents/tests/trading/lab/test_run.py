"""Fetching through the guard, the whole run in processes, the daily loop, and posting. No network."""

import asyncio
import json
import threading
import time
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
import respx

from blackdivision.core.config import Settings
from blackdivision.core.laravel import LaravelClient
from blackdivision.departments.trading.feed import FeedError, KrakenFeed
from blackdivision.departments.trading.history import _save
from blackdivision.departments.trading.lab import run as lab_run
from blackdivision.departments.trading.lab import service
from blackdivision.departments.trading.lab import __main__ as cli
from blackdivision.departments.trading.lab.data import cached_minutes, check, extend, fetch
from blackdivision.departments.trading.lab.simulate import Costs
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.lab.synthetic import random_walk
from blackdivision.departments.trading.models import Candle
from blackdivision.departments.trading.netguard import GuardedClient

WIDTH = {60: 3600, 240: 14400, 1440: 86400}


def kraken(request: httpx.Request) -> httpx.Response:
    interval = int(request.url.params["interval"])
    rows = [[c.ts, str(c.open), str(c.high), str(c.low), str(c.close), "0", "1.0", 3] for c in random_walk(400, interval, WIDTH[interval])]
    return httpx.Response(200, json={"error": [], "result": {"PAIR": rows, "last": 1}})


def test_the_correction_counts_everything_that_is_tried():
    series = {(pair, tf): random_walk(320, 1) for pair in ("BTC/EUR", "ETH/EUR") for tf in ("1h", "4h", "1d")}
    work = lab_run.jobs(series, Costs())
    assert len(work) == 6 * 2 * 3 * 2 and len({j.id for j in work}) == 72
    assert {j.tried for j in work} == {sum(len(s.grid) for s in STRATEGIES.values()) * 12}
    assert lab_run.jobs({("BTC/EUR", "1d"): random_walk(200, 1)}, Costs()) == []  # too short to say anything


async def test_fetch_asks_kraken_for_three_timeframes_with_pauses(tmp_path):
    pauses: list[float] = []

    async def sleep(seconds: float) -> None:
        pauses.append(seconds)

    with respx.mock:
        route = respx.get(url__startswith="https://api.kraken.com/0/public/OHLC").mock(side_effect=kraken)
        async with httpx.AsyncClient(trust_env=False) as client:
            series = await fetch(KrakenFeed(GuardedClient(client, [])), ["BTC/EUR", "ETH/EUR"], cache=tmp_path, sleep=sleep)
    assert {tuple(c.request.url.params[k] for k in ("pair", "interval")) for c in route.calls} == {
        (p, i) for p in ("XBTEUR", "ETHEUR") for i in ("60", "240", "1440")}
    assert pauses == [1.1] * 5
    assert {k: len(v) for k, v in series.items()} == {(p, t): 399 for p in ("BTC/EUR", "ETH/EUR") for t in ("1h", "4h", "1d")}  # the unfinished candle is gone


def test_broken_candles_are_refused():
    good = random_walk(5, 1)
    assert check(good, "x") == good
    for bad in ([good[1], good[0]], [good[0], good[0]], [Candle(0, 1, 2, 0, 1, 1)], [Candle(0, 1, 0.5, 0.4, 1, 1)], [Candle(0, float("nan"), 2, 1, 1, 1)]):
        with pytest.raises(FeedError):
            check(bad, "x")


def test_downloaded_minutes_extend_the_hours_only_without_a_gap(tmp_path):
    def day(d: date) -> list[Candle]:
        start = int(datetime(d.year, d.month, d.day, tzinfo=UTC).timestamp())
        return [Candle(start + i * 60, 10, 11, 9, 10, 1.0) for i in range(1440)]

    for d in (date(2026, 12, 1), date(2026, 12, 3), date(2026, 12, 4)):
        _save(tmp_path, "BTC/EUR", d, day(d))
    minutes = cached_minutes("BTC/EUR", tmp_path, today=date(2026, 12, 24))
    assert len(minutes) == 2880 and minutes[0].ts == day(date(2026, 12, 3))[0].ts  # the 1st is not connected
    assert cached_minutes("ETH/EUR", tmp_path) == []
    joined = [Candle(minutes[-1].ts + 60 + i * 3600, 10, 11, 9, 10, 1.0) for i in range(3)]
    assert len(extend(joined, minutes)) == 51
    later = [Candle(c.ts + 3600, 10, 11, 9, 10, 1.0) for c in joined]
    assert extend(later, minutes) == later


def small() -> dict:
    return {("BTC/EUR", "1d"): random_walk(330, 1, 86400)}


def test_the_whole_run_in_processes_prints_a_dutch_table():
    results = lab_run.run_all(small(), Costs(), workers=2)
    assert [r["strategy"] for r in results] == [s for s in STRATEGIES for _ in range(2)]
    text = lab_run.report(results, Costs(), 82)
    assert "Papier, geen echt geld, geen advies" in text and "Geen bewijs" in text and "0,25% per kant" in text
    assert text.count("| BTC/EUR | 1d |") == 12


def test_a_stop_signal_ends_the_run():
    stop = threading.Event()
    stop.set()
    with pytest.raises(lab_run.Stopped):
        lab_run.run_all(small(), Costs(), workers=1, stop=stop)


def test_next_run_is_at_twenty_past_midnight():
    assert service.until_next(datetime(2026, 12, 24, 0, 0, tzinfo=UTC)) == 20 * 60
    assert service.until_next(datetime(2026, 12, 24, 0, 20, tzinfo=UTC)) == 86400
    assert service.until_next(datetime(2026, 12, 24, 23, 20, tzinfo=UTC)) == 3600


async def test_the_daily_loop_runs_and_survives_a_failure():
    pauses: list[float] = []
    now = datetime(2026, 12, 24, 23, 20, tzinfo=UTC)
    runs = iter([FeedError("Kraken is down"), None])

    async def sleep(seconds: float) -> None:
        pauses.append(seconds)
        if len(pauses) == 3:
            raise asyncio.CancelledError

    async def once() -> None:
        if error := next(runs):
            raise error

    with pytest.raises(asyncio.CancelledError):
        await service.lab_loop(once, clock=lambda: now, sleep=sleep)
    assert pauses == [service.FIRST_DELAY, service.RETRY, 3600]


async def test_the_sums_never_hold_up_the_event_loop(monkeypatch):
    """The desk ticks on the same loop: while the lab works, a heartbeat keeps its rhythm."""
    def slow(series, costs, workers, stop):
        time.sleep(0.3)
        return [{"id": "x"}]

    async def no_fetch(*args, **kwargs):
        return small()

    monkeypatch.setattr(service, "run_all", slow)
    monkeypatch.setattr(service, "fetch", no_fetch)
    task = asyncio.create_task(service.run_and_post(Settings(_env_file=None, service_token="s"), post=False))
    beats = 0
    while not task.done():
        await asyncio.sleep(0.01)
        beats += 1
    assert beats >= 10 and task.result() == [{"id": "x"}]


async def test_a_shutdown_tells_the_worker_to_stop(monkeypatch):
    seen: list[threading.Event] = []

    def waits(series, costs, workers, stop):
        seen.append(stop)
        stop.wait(5)
        raise lab_run.Stopped

    async def no_fetch(*args, **kwargs):
        return small()

    monkeypatch.setattr(service, "run_all", waits)
    monkeypatch.setattr(service, "fetch", no_fetch)
    task = asyncio.create_task(service.run_and_post(Settings(_env_file=None, service_token="s")))
    while not seen:
        await asyncio.sleep(0.01)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert seen[0].is_set()


async def test_the_set_is_replaced_in_laravel():
    with respx.mock:
        route = respx.put("http://laravel.test/api/service/trading/lab").mock(return_value=httpx.Response(200, json={"ok": True}))
        at = datetime(2026, 12, 24, tzinfo=UTC) + timedelta(hours=1)
        await LaravelClient("http://laravel.test", "s").replace_lab(at, [{"id": "x"}])
    assert route.calls[0].request.headers["X-Service-Token"] == "s"
    assert json.loads(route.calls[0].request.content) == {"made_at": "2026-12-24T01:00:00+00:00", "results": [{"id": "x"}]}


def test_minutes_with_a_short_history_give_a_hint_and_no_crash(monkeypatch, capsys):
    async def nothing(*args, **kwargs):
        return []

    monkeypatch.setattr(cli, "run_and_post", nothing)
    monkeypatch.setattr(cli, "report", lambda *args: "")
    monkeypatch.setattr(cli, "cached_minutes", lambda pair: random_walk(600, 1))
    assert cli.main(["--minutes"]) == 0
    assert "te weinig" in capsys.readouterr().out
