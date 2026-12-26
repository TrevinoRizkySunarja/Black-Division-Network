"""POST /v1/team-runs and the calls it leads to on Laravel's side."""

import json
import time

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from blackdivision.app import create_app
from blackdivision.core.laravel import LaravelClient, RunGone

from ..conftest import BASE
from .helpers import BRIEF, RUN

H = {"X-Service-Token": "s"}
BODY = {"run_id": RUN, "department": "ads", "title": "Advertentie", "brief": BRIEF, "workflows": {"tracker": "Lees eerst.", "maker": None}}


@pytest.fixture
def puts(laravel):
    seen: list[tuple[str, dict]] = []

    def keep(request: httpx.Request) -> httpx.Response:
        seen.append((request.url.path.removeprefix("/api/service/team-runs/"), json.loads(request.content)))
        return httpx.Response(200, json={"ok": True})

    router = respx.mock(assert_all_called=False)
    with router:
        router.put(url__regex=rf"{BASE}/api/service/team-runs/.+").mock(side_effect=keep)
        router.get(f"{BASE}/api/service/knowledge").mock(side_effect=laravel._knowledge)
        yield seen


def test_a_run_is_accepted_at_once_and_reported_step_by_step(team, puts):
    with TestClient(create_app(team)) as c:
        reply = c.post("/v1/team-runs", json=BODY, headers=H)
        assert reply.status_code == 202
        for _ in range(100):
            if puts and puts[-1][1]["status"] == "review":
                break
            time.sleep(0.02)
    assert puts[0] == (RUN, {"status": "running", "result": None, "error": None})
    assert puts[1] == (f"{RUN}/steps/1", {"role": "tracker", "agent": "ads_tracker", "status": "running", "output": None, "verdict": None})
    assert [path for path, body in puts if body["status"] == "done"] == [f"{RUN}/steps/{n}" for n in range(1, 6)]
    assert puts[-1][0] == RUN and puts[-1][1]["status"] == "review" and "Voorbeeld" in puts[-1][1]["result"]


def test_a_run_asks_for_the_knowledge_of_its_department_and_the_chat_never_does(team, puts, laravel):
    with TestClient(create_app(team)) as c:
        c.post("/v1/team-runs", json=BODY, headers=H)
        for _ in range(100):
            if puts and puts[-1][1]["status"] == "review":
                break
            time.sleep(0.02)
        assert laravel.knowledge_params == [{"department": BODY["department"]}]
        laravel.knowledge_params.clear()
        c.post("/v1/chat", json={"conversation_id": 1, "session_id": "session-0001", "message": "Wat zijn jullie openingstijden?"}, headers=H)
    assert laravel.knowledge_params == [{"audience": "public"}]


def test_the_endpoint_needs_the_token_and_a_department_with_a_team(team):
    c = TestClient(create_app(team))
    assert c.post("/v1/team-runs", json=BODY).status_code == 401
    for change in ({"department": "trading"}, {"department": "sales"}, {"run_id": "1"}, {"brief": ""}, {"brief": "x" * 4001}, {"title": ""}):
        assert c.post("/v1/team-runs", json={**BODY, **change}, headers=H).status_code == 422


def test_a_full_queue_answers_503(team, puts):
    team.runs._capacity = 0
    with TestClient(create_app(team)) as c:
        assert c.post("/v1/team-runs", json=BODY, headers=H).status_code == 503


@pytest.mark.parametrize("status", [404, 409])
async def test_a_run_that_is_over_in_laravel_is_recognised(status):
    with respx.mock:
        respx.put(f"{BASE}/api/service/team-runs/{RUN}").mock(return_value=httpx.Response(status))
        with pytest.raises(RunGone):
            await LaravelClient(BASE, "s").update_run(RUN, "running")
