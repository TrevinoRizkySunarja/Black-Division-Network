"""The live round with a made-up Laravel and Kraken: what it reads, sends, drops, and survives."""

import asyncio
import json
from datetime import UTC, datetime

import httpx
import pytest
import respx

from blackdivision.core.config import Settings
from blackdivision.core.laravel import LaravelClient, PilotMoved, ReportRefused
from blackdivision.core.llm import LLMUnavailable
from blackdivision.departments.trading.feed import FeedError
from blackdivision.departments.trading.lab.walkforward import SECONDS
from blackdivision.departments.trading.pilot import live
from blackdivision.departments.trading.pilot.engine import new_state
from blackdivision.departments.trading.pilot.live import PilotRound, pilot_loop
from blackdivision.departments.trading.pilot.settings import PilotSettings

from .helpers import END, check_report, world

CONFIG = Settings(_env_file=None, service_token="s")
MINUTES = {60: "1h", 240: "4h", 1440: "1d"}


class Laravel:
    def __init__(self, settings: PilotSettings, state: dict | None = None, **kw) -> None:
        self.answer = {"running": True, "revision": 7, "settings": settings.data(), "state": state, "decisions": [], "instructions": None, "started_at": None, **kw}
        self.sent: list[tuple[int, dict, dict]] = []
        self.moved = False

    async def pilot(self) -> dict:
        return json.loads(json.dumps(self.answer))  # as it comes over the line

    async def put_pilot(self, revision, state, report) -> int:
        if self.moved:
            raise PilotMoved
        self.sent.append((revision, state, report))
        self.answer["state"] = json.loads(json.dumps(state))
        return revision


class Kraken:
    def __init__(self, series, clock) -> None:
        self.series, self.clock, self.asked, self.down = series, clock, [], set()

    async def ohlc(self, pair, interval):
        name = MINUTES[interval]
        self.asked.append((pair, name))
        if pair in self.down:
            raise FeedError("weg")
        return [c for c in self.series[pair, name] if c.ts + SECONDS[name] <= self.clock()][-720:]


async def no_sleep(_: float) -> None:
    return None


class Clock:
    def __init__(self, now: int) -> None:
        self.now = now

    def __call__(self) -> int:
        return self.now


def setup(settings=None, llm=None, back=6 * 86_400, **kw):
    settings = settings or PilotSettings(strategies=("macd", "supertrend"), risk_per_trade=0.01)
    clock = Clock(END - back)
    laravel, kraken = Laravel(settings, **kw), Kraken(world("live", settings, 420), clock)
    return settings, clock, laravel, kraken, PilotRound(laravel, kraken, CONFIG, llm, clock, no_sleep)


async def test_the_first_round_makes_a_state_and_a_report():
    settings, clock, laravel, kraken, rounds = setup()
    assert await rounds.run() == "sent"
    revision, state, report = laravel.sent[0]
    assert revision == 7 and state["began"] == clock.now and report["equity"] == 10_000 and report["trades_count"] == 0
    assert any(m["rule"] for m in report["markets"]) or all(m["state"] == "cash" for m in report["markets"])
    check_report(report, settings, trial=False)


async def test_it_only_asks_kraken_when_a_candle_has_closed_and_only_sends_what_changed():
    settings, clock, laravel, kraken, rounds = setup()
    await rounds.run()
    first = len(kraken.asked)
    assert first == 4  # two markets, 4h and one slower
    clock.now += 300
    assert await rounds.run() == "same" and len(kraken.asked) == first and len(laravel.sent) == 1
    clock.now += 3600
    assert await rounds.run() == "sent" and len(kraken.asked) == first  # a sign of life every hour
    clock.now += 3 * 3600
    assert await rounds.run() == "sent" and sorted(kraken.asked[first:]) == [("BTC/EUR", "4h"), ("ETH/EUR", "4h")]


async def test_days_away_are_caught_up_the_same_as_when_it_had_been_there():
    settings, clock, laravel, _, rounds = setup()
    await rounds.run()
    start = laravel.answer["state"]
    while clock.now < END - 3600:
        clock.now += 1800
        await rounds.run()
    _, late, away, _, once = setup(back=0, state=start)
    late.now = clock.now
    await once.run()
    assert away.sent[-1][1] == laravel.sent[-1][1]
    check_report(away.sent[-1][2], settings, trial=False)


async def test_switched_off_does_nothing():
    _, _, laravel, kraken, rounds = setup(running=False)
    assert await rounds.run() == "off" and not laravel.sent and not kraken.asked


async def test_when_a_person_was_first_the_work_is_dropped():
    _, _, laravel, _, rounds = setup()
    laravel.moved = True
    assert await rounds.run() == "moved" and not laravel.sent
    laravel.moved = False
    assert await rounds.run() == "sent"


async def test_one_silent_market_does_not_stop_the_other_and_no_market_at_all_is_an_error():
    _, clock, laravel, kraken, rounds = setup()
    await rounds.run()
    kraken.down = {"ETH/EUR"}
    clock.now += 86_400
    assert await rounds.run() == "sent" and laravel.sent[-1][1]["clock"] > laravel.sent[0][1]["clock"]
    kraken.down = {"ETH/EUR", "BTC/EUR"}
    clock.now += 86_400
    with pytest.raises(FeedError):
        await rounds.run()


class Model:
    def __init__(self, error: Exception | None = None) -> None:
        self.error, self.calls = error, 0

    async def complete(self, task, system, user, schema=None):
        self.calls += 1
        if self.error:
            raise self.error
        return json.dumps({"choice": [], "summary": "Een rustige dag. Er was geen groot verlies en er is niets veranderd.", "good": [], "bad": []})


@pytest.mark.parametrize("model", [Model(), Model(LLMUnavailable("weg"))])
async def test_claude_writes_only_the_newest_reviews_and_the_rules_do_the_rest(model):
    settings, clock, laravel, _, rounds = setup(llm=model)
    await rounds.run()
    clock.now += 5 * 86_400
    assert await rounds.run() == "sent"
    reviews = laravel.sent[-1][2]["reviews"]
    assert len(reviews) >= 4 and 1 <= model.calls <= live.CALLS
    assert {r["by"] for r in reviews[:-live.CALLS]} == {"rules"}
    assert (reviews[-1]["by"] == "claude") == (model.error is None)
    check_report(laravel.sent[-1][2], settings, trial=False)


async def test_a_shutdown_does_not_wait_for_claude():
    class Slow(Model):
        async def complete(self, *a, **k):
            self.calls += 1
            await asyncio.sleep(60)

    model = Slow()
    _, clock, laravel, _, rounds = setup(llm=model)
    await rounds.run()
    clock.now += 86_400 * 2
    task = asyncio.create_task(rounds.run())
    while not model.calls:
        await asyncio.sleep(0.01)
    task.cancel()
    async with asyncio.timeout(3):
        with pytest.raises(asyncio.CancelledError):
            await task
    assert len(laravel.sent) == 1


async def test_the_loop_goes_on_after_a_failure():
    pauses, runs = [], iter([FeedError("weg"), "sent"])

    async def sleep(seconds):
        pauses.append(seconds)
        if len(pauses) == 3:
            raise asyncio.CancelledError

    async def once():
        if isinstance(found := next(runs), Exception):
            raise found
        return found

    with pytest.raises(asyncio.CancelledError):
        await pilot_loop(once, sleep=sleep)
    assert pauses == [live.FIRST_DELAY, live.EVERY, live.EVERY]


async def test_the_client_knows_the_answers_of_laravel():
    base = "http://laravel.test/api/service/trading"
    state = new_state(PilotSettings(), 0)
    with respx.mock:
        respx.get(f"{base}/pilot").mock(return_value=httpx.Response(200, json={"running": False}))
        route = respx.put(f"{base}/pilot").mock(side_effect=[httpx.Response(200, json={"revision": 3}), httpx.Response(409), httpx.Response(422, text="fout")])
        stats = respx.put(f"{base}/candle-stats").mock(return_value=httpx.Response(200, json={"data": {"results": 1}}))
        client = LaravelClient("http://laravel.test", "s")
        assert await client.pilot() == {"running": False}
        assert await client.put_pilot(3, state, {"x": 1}) == 3
        assert json.loads(route.calls[0].request.content) == {"revision": 3, "state": state, "report": {"x": 1}}
        with pytest.raises(PilotMoved):
            await client.put_pilot(3, {}, {})
        with pytest.raises(ReportRefused):
            await client.put_pilot(3, {}, {})
        await client.replace_candle_stats(datetime(2026, 12, 27, tzinfo=UTC), [{"pattern": "doji"}])
    assert json.loads(stats.calls[0].request.content)["results"] == [{"pattern": "doji"}] and stats.calls[0].request.headers["X-Service-Token"] == "s"
