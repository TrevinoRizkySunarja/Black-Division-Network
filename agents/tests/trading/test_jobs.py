"""Trial runs and tests that somebody asked for: the endpoint, the work, and every way it can end."""

import asyncio
import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from pydantic import ValidationError

from blackdivision.app import create_app
from blackdivision.core.config import Settings
from blackdivision.core.laravel import LaravelClient, RunGone
from blackdivision.departments.trading import jobs as module
from blackdivision.departments.trading.feed import FeedError
from blackdivision.departments.trading.jobs import ERRORS, Busy, TestInput, TradingJobs
from blackdivision.departments.trading.lab.synthetic import random_walk
from blackdivision.departments.trading.pilot import trial
from blackdivision.departments.trading.pilot.settings import PilotSettings

from .pilot.helpers import check_report, world

CONFIG = Settings(_env_file=None, service_token="s")
UUID = "0b0e8d5e-6a83-4e0e-9e0a-3f5c5b1c7a11"
H = {"X-Service-Token": "s"}
TEST = {"strategy": "macd", "market": "BTC/EUR", "timeframe": "1d", "side": "long", "params": None}


class Reports:
    def __init__(self, *errors) -> None:
        self.calls, self.errors = [], list(errors)

    async def update_job(self, uuid, status, progress=None, result=None, error=None) -> None:
        if self.errors and (found := self.errors.pop(0)):
            raise found
        self.calls.append((status, progress, result, error))


def runner(reports, series=None) -> TradingJobs:
    async def load(wanted):
        if isinstance(series, Exception):
            raise series
        return {key: series[key] for key in wanted}

    async def sleep(_):
        return None

    return TradingJobs(reports, CONFIG, load, sleep)


async def ended(jobs: TradingJobs) -> None:
    async with asyncio.timeout(60):
        while jobs._active:
            await asyncio.sleep(0.02)


async def test_a_trial_in_parts_gives_the_report_of_a_trial_in_one_go():
    settings = PilotSettings(strategies=("macd", "inside_bar"))
    series, reports = world("trial", settings, 420), Reports()
    jobs = runner(reports, series)
    jobs.start(UUID, settings)
    await ended(jobs)
    assert {c[0] for c in reports.calls[:-1]} == {"running"} and len(reports.calls) >= 10
    progress = [c[1] for c in reports.calls]
    assert progress == sorted(progress) and progress[-1] == 1.0
    status, _, result, error = reports.calls[-1]
    assert status == "done" and error is None and result == trial.run(settings, series, jobs._costs)
    check_report(result, settings)
    assert len(json.dumps(result)) < 1_000_000


@pytest.mark.parametrize("params", [None, {"fast": 12, "slow": 26, "signal": 9}])
async def test_a_test_gives_a_lab_result_with_a_report_in_words(params):
    reports = Reports()
    jobs = runner(reports, {("BTC/EUR", "1d"): random_walk(400, 4, 86400)})
    jobs.start(UUID, TestInput(**{**TEST, "params": params}))
    await ended(jobs)
    status, _, result, _ = reports.calls[-1]
    assert status == "done" and result["id"] == "macd:BTC-EUR:1d:long" and result["combinations"] == (1 if params else 8)
    text = result["report_text"]
    assert "Papier, geen echt geld, geen advies" in text and "snel gemiddelde" in text and "fast" not in text and "\u2014" not in text
    assert ("vooraf opgegeven" in text) == bool(params) and result["why"] in text


async def fails(series, given, reports=None) -> tuple:
    reports = reports or Reports()
    jobs = runner(reports, series)
    jobs.start(UUID, given)
    await ended(jobs)
    return reports.calls[-1]


async def test_every_failure_ends_in_dutch():
    assert await fails(FeedError("x"), TestInput(**TEST)) == ("failed", None, None, ERRORS["feed"])
    assert await fails({("BTC/EUR", "1d"): random_walk(200, 1, 86400)}, TestInput(**TEST)) == ("failed", None, None, ERRORS["short"])
    assert await fails(world("short", PilotSettings(), 200), PilotSettings()) == ("failed", None, None, ERRORS["short"])
    assert await fails(RuntimeError("iets geheims"), PilotSettings()) == ("failed", None, None, ERRORS["internal"])


async def test_a_job_that_takes_too_long_is_stopped(monkeypatch):
    monkeypatch.setattr(module, "TIMEOUT", 0.05)

    async def load(_):
        await asyncio.sleep(5)

    reports = Reports()
    jobs = TradingJobs(reports, CONFIG, load)
    jobs.start(UUID, TestInput(**TEST))
    await ended(jobs)
    assert reports.calls[-1] == ("failed", None, None, ERRORS["timeout"])


async def test_a_hiccup_in_laravel_is_tried_again_and_a_job_that_is_gone_stops():
    series = {("BTC/EUR", "1d"): random_walk(400, 4, 86400)}
    reports = Reports(httpx.ConnectError("weg"), None, httpx.ConnectError("weg"))
    assert (await fails(series, TestInput(**TEST), reports))[0] == "done"
    gone = Reports(RunGone("409"))
    jobs = runner(gone, series)
    jobs.start(UUID, TestInput(**TEST))
    await ended(jobs)
    assert gone.calls == []


async def test_two_at_the_same_time_and_a_shutdown_is_told():
    async def load(_):
        await asyncio.sleep(60)

    reports = Reports()
    jobs = TradingJobs(reports, CONFIG, load)
    jobs.start("a", TestInput(**TEST))
    jobs.start("a", TestInput(**TEST))  # the same job twice is one job
    jobs.start("b", TestInput(**TEST))
    with pytest.raises(Busy):
        jobs.start("c", TestInput(**TEST))
    await asyncio.sleep(0.01)
    await jobs.close()
    assert [c for c in reports.calls if c[0] == "failed"] == [("failed", None, None, ERRORS["stopped"])] * 2
    with pytest.raises(Busy):
        jobs.start("d", TestInput(**TEST))


@pytest.mark.parametrize("wrong", [
    {"strategy": "geheim"}, {"market": "DOGE/EUR"}, {"timeframe": "5m"}, {"side": "short"}, {"market": "AAPLx/USD", "timeframe": "4h"},
    {"market": "AAPLx/USD", "side": "long_short"}, {"strategy": "opening_range"}, {"params": {"fast": 12}}, {"params": {"fast": 30, "slow": 20, "signal": 9}},
    {"params": {"fast": 1.5, "slow": 20, "signal": 9}}, {"params": {"fast": 12, "slow": 1e9, "signal": 9}}, {"params": {"fast": 12, "slow": float("nan"), "signal": 9}},
    {"extra": 1}])
def test_a_test_that_makes_no_sense_is_refused(wrong):
    with pytest.raises(ValidationError):
        TestInput(**{**TEST, **wrong})


def test_the_endpoint(team):
    async def load(_):
        await asyncio.sleep(60)

    reports = Reports()
    app = create_app(team, trading_jobs=TradingJobs(reports, CONFIG, load))
    with TestClient(app) as client:
        def post(uuid=UUID, headers=H, **body):
            return client.post("/v1/trading/jobs", json={"job_id": uuid, "kind": "test", "input": TEST, **body}, headers=headers)

        assert post(headers={}).status_code == 401
        assert post(kind="iets").status_code == 422 and post(uuid="x").status_code == 422
        refused = post(input={**TEST, "market": "geheime-markt"})
        assert refused.status_code == 422 and "geheime-markt" not in refused.text and refused.json()["detail"][0]["loc"] == ["body", "input", "market"]
        assert post(kind="trial", input={"risk_per_trade": 0.5}).status_code == 422
        first = post()
        assert first.status_code == 202 and first.json() == {"job_id": UUID, "status": "accepted"}
        assert post().status_code == 202  # sent twice by a queue: still one job
        assert post(uuid=UUID[:-1] + "2", kind="trial", input=PilotSettings().data()).status_code == 202
        assert post(uuid=UUID[:-1] + "3").status_code == 429
    assert [c[0] for c in reports.calls].count("failed") == 2  # told at the shutdown


async def test_the_client_tells_laravel_and_hears_when_a_job_is_gone():
    url = f"http://laravel.test/api/service/trading/jobs/{UUID}"
    with respx.mock:
        route = respx.put(url).mock(side_effect=[httpx.Response(200, json={}), httpx.Response(409), httpx.Response(404)])
        client = LaravelClient("http://laravel.test", "s")
        await client.update_job(UUID, "running", progress=0.2)
        assert json.loads(route.calls[0].request.content) == {"status": "running", "progress": 0.2}
        for _ in range(2):
            with pytest.raises(RunGone):
                await client.update_job(UUID, "running")
