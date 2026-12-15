from datetime import UTC, datetime

import httpx
import respx

from blackdivision.core.kb import KnowledgeEntry
from blackdivision.core.laravel import LaravelClient

BASE = "http://laravel.test"


@respx.mock
async def test_client_sends_token_and_parses_knowledge():
    route = respx.get(f"{BASE}/api/service/knowledge").mock(
        return_value=httpx.Response(200, json={"data": [{"id": 1, "title": "Open", "body": "Ma-vr", "category": "faq"}]})
    )
    entries = await LaravelClient(BASE, "secret").knowledge()
    assert entries == [KnowledgeEntry(1, "Open", "Ma-vr", "faq")]
    assert route.calls.last.request.headers["X-Service-Token"] == "secret"


@respx.mock
async def test_events_pass_since_and_type():
    route = respx.get(f"{BASE}/api/service/events").mock(return_value=httpx.Response(200, json={"data": [{"id": 1}]}))
    since = datetime(2026, 12, 8, tzinfo=UTC)
    assert await LaravelClient(BASE, "s").events(since, "chat.unanswered") == [{"id": 1}]
    params = route.calls.last.request.url.params
    assert params["type"] == "chat.unanswered"
    assert params["since"].startswith("2026-12-08T00:00:00")


@respx.mock
async def test_post_event_swallows_network_errors():
    respx.post(f"{BASE}/api/service/events").mock(side_effect=httpx.ConnectError("down"))
    await LaravelClient(BASE, "s").post_event("tracker", "chat.received", "hoi")  # must not raise


@respx.mock
async def test_propose_action_posts_contract_body():
    route = respx.post(f"{BASE}/api/service/actions").mock(return_value=httpx.Response(201, json={"data": {"id": 3}}))
    await LaravelClient(BASE, "s").propose_action("kb_suggestion", {"title": "t", "body": "b", "question_key": "k"}, "commander", "asked 3 times")
    import json
    assert json.loads(route.calls.last.request.content) == {
        "type": "kb_suggestion", "payload": {"title": "t", "body": "b", "question_key": "k"}, "proposed_by": "commander", "reason": "asked 3 times",
    }
