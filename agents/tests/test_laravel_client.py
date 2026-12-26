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


# --- trading desk and audience (company map module) ---------------------------------------------

import pytest  # noqa: E402

from blackdivision.core.laravel import PositionConflict, PositionRejected  # noqa: E402
from blackdivision.departments.trading.desk_state import Proposal  # noqa: E402


def _body(route) -> dict:
    import json

    return json.loads(route.calls.last.request.content)


@respx.mock
async def test_knowledge_requests_public_audience():
    route = respx.get(f"{BASE}/api/service/knowledge").mock(return_value=httpx.Response(200, json={"data": []}))
    await LaravelClient(BASE, "s").knowledge()
    assert route.calls.last.request.url.params["audience"] == "public"
    await LaravelClient(BASE, "s").knowledge(audience=None)
    assert "audience" not in route.calls.last.request.url.params


@respx.mock
async def test_knowledge_of_a_department_is_asked_for_by_name_and_never_together_with_the_public():
    route = respx.get(f"{BASE}/api/service/knowledge").mock(return_value=httpx.Response(200, json={"data": []}))
    await LaravelClient(BASE, "s").department_knowledge("ads")
    assert dict(route.calls.last.request.url.params) == {"department": "ads"}


async def test_customer_team_reads_only_the_public_knowledge(team, laravel):
    await team.registry.call("predictor", "kb_search", query="openingstijden")
    assert laravel.knowledge_params and all(p.get("audience") == "public" for p in laravel.knowledge_params)


@respx.mock
async def test_agents_registry_maps_slug_to_enabled():
    respx.get(f"{BASE}/api/service/agents").mock(return_value=httpx.Response(200, json={"data": [
        {"key": "trading.entry", "slug": "entry", "enabled": True, "status": "running"},
        {"key": "trading.scalper", "slug": "scalper", "enabled": False, "status": "running"},
        {"key": "trading.hedge", "enabled": True, "status": "running"},
    ]}))
    assert await LaravelClient(BASE, "s").agents_registry() == {"entry": True, "scalper": False, "hedge": True}


@respx.mock
async def test_trading_state_returns_account_and_positions():
    body = {"account": {"cash": "9990.00", "day_start_equity": "10000.00", "halted": False}, "positions_open": []}
    respx.get(f"{BASE}/api/service/trading/state").mock(return_value=httpx.Response(200, json=body))
    assert await LaravelClient(BASE, "s").trading_state() == body


@respx.mock
async def test_open_position_posts_contract_body_and_returns_id():
    route = respx.post(f"{BASE}/api/service/trading/positions").mock(return_value=httpx.Response(201, json={"id": 42}))
    p = Proposal("entry", "BTC/EUR", "long", 0.05, 89000.0, 93000.0, "EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR")
    assert await LaravelClient(BASE, "s").open_position(p, 90000.1, 11.25) == 42
    assert _body(route) == {
        "agent": "entry", "pair": "BTC/EUR", "side": "long", "size": "0.05000000", "entry_price": "90000.10000000",
        "stop_price": "89000.00000000", "target_price": "93000.00000000", "fee": "11.25000000",
        "reason": "EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR",
    }


@respx.mock
async def test_open_position_422_raises_rejected():
    respx.post(f"{BASE}/api/service/trading/positions").mock(return_value=httpx.Response(422, json={"message": "halted"}))
    p = Proposal("entry", "BTC/EUR", "long", 0.05, 89000.0, None, "r")
    with pytest.raises(PositionRejected):
        await LaravelClient(BASE, "s").open_position(p, 90000.0, 1.0)


@respx.mock
async def test_close_position_409_raises_conflict():
    respx.patch(f"{BASE}/api/service/trading/positions/7").mock(return_value=httpx.Response(409, json={"message": "no longer open"}))
    with pytest.raises(PositionConflict):
        await LaravelClient(BASE, "s").close_position(7, 90000.0, 2.25, "stop geraakt", agent="risk")


@respx.mock
async def test_move_stop_409_raises_conflict():
    respx.patch(f"{BASE}/api/service/trading/positions/7").mock(return_value=httpx.Response(409, json={}))
    with pytest.raises(PositionConflict):
        await LaravelClient(BASE, "s").move_stop(7, 90000.0)


@respx.mock
async def test_trading_writes_match_the_contract():
    from datetime import UTC, datetime

    c = LaravelClient(BASE, "s")
    patch = respx.patch(f"{BASE}/api/service/trading/positions/3").mock(return_value=httpx.Response(200, json={"data": {}}))
    await c.close_position(3, 101.5, 0.25, "doel +2R bereikt", agent="exit")
    assert _body(patch) == {"exit_price": "101.50000000", "fee": "0.25000000", "reason": "doel +2R bereikt", "agent": "exit"}
    await c.move_stop(3, 100.0, agent="risk", reason="stop naar instap na +1R")
    assert _body(patch) == {"stop_price": "100.00000000", "agent": "risk", "reason": "stop naar instap na +1R"}

    equity = respx.post(f"{BASE}/api/service/trading/equity").mock(return_value=httpx.Response(201, json={"data": {}}))
    await c.record_equity(10012.3456)
    assert _body(equity) == {"equity": "10012.35"}

    halt = respx.post(f"{BASE}/api/service/trading/halt").mock(return_value=httpx.Response(200, json={"data": {}}))
    await c.halt(datetime(2026, 12, 22, 23, 0, tzinfo=UTC), "dagverlies 3%")
    assert _body(halt) == {"until": "2026-12-22T23:00:00+00:00", "reason": "dagverlies 3%", "agent": "risk", "reset_at": None}

    snap = respx.post(f"{BASE}/api/service/trading/snapshot").mock(return_value=httpx.Response(200, json={"ok": True}))
    news = {"state": "quiet", "since": "2026-12-22T10:00:00+00:00", "headlines": [{"title": "t", "url": "", "at": None}]}
    await c.post_snapshot({"BTC/EUR": 90000.0}, news, {"daily_loss_used": 0.0, "exposure": 0.21})
    assert _body(snap) == {
        "marks": {"BTC/EUR": "90000.00000000"},
        "news": {"state": "quiet", "since": "2026-12-22T10:00:00+00:00", "headlines": [{"title": "t", "url": None, "at": None}]},
        "risk": {"daily_loss_used": 0.0, "exposure": 0.21},
    }
    await c.post_snapshot({"BTC/EUR": 90000.0}, None, None, marks_at=datetime(2026, 12, 22, 10, 0, tzinfo=UTC))
    assert _body(snap)["marks_at"] == "2026-12-22T10:00:00+00:00"


def test_trading_client_never_calls_a_non_service_path():
    """The ledger client talks to Laravel's service API only; there is no exchange anywhere in it."""
    import inspect

    from blackdivision.core import laravel as module

    source = inspect.getsource(module).lower()
    for banned in ("kraken", "addorder", "/0/private", "api-sign"):
        assert banned not in source


@respx.mock
async def test_missing_position_counts_as_a_conflict_and_422_as_rejected():
    c = LaravelClient(BASE, "s")
    respx.patch(f"{BASE}/api/service/trading/positions/8").mock(return_value=httpx.Response(404, json={"message": "nope"}))
    with pytest.raises(PositionConflict):
        await c.close_position(8, 1.0, 0.0, "r")
    respx.patch(f"{BASE}/api/service/trading/positions/9").mock(
        return_value=httpx.Response(422, json={"message": "A stop may only move towards the price."}))
    with pytest.raises(PositionRejected, match="towards"):
        await c.move_stop(9, 1.0)


@respx.mock
async def test_snapshot_stays_within_what_laravel_validates():
    """One odd headline link or a wiped-out account must not get the whole snapshot refused."""
    snap = respx.post(f"{BASE}/api/service/trading/snapshot").mock(return_value=httpx.Response(200, json={"ok": True}))
    urls = ["https://www.coindesk.com/a?utm=1#x", "javascript:alert(1)", "https://x.test/a b", "https://x.test/[1]", "https://x.test/" + "a" * 500]
    news = {"state": "quiet", "since": None, "headlines": [{"title": "t", "url": u, "at": None} for u in urls]}
    await LaravelClient(BASE, "s").post_snapshot({"BTC/EUR": 1.0}, news, {"daily_loss_used": 0.0, "exposure": float("inf")})
    body = _body(snap)
    assert [h["url"] for h in body["news"]["headlines"]] == [urls[0], None, None, None, None]
    assert body["risk"]["exposure"] == 100.0


@respx.mock
async def test_stop_history_reads_the_first_stop_and_the_move_from_the_log():
    def events(request: httpx.Request) -> httpx.Response:
        payload = {"position_id": 4, "stop_price": "95.00000000"}
        if request.url.params["type"] == "trading.stop_moved":
            payload = {"position_id": 4, "stop_price": "100.00000000"}
        return httpx.Response(200, json={"data": [{"id": 1, "payload": payload, "created_at": "2026-12-22T10:05:00.000000Z"}]})

    respx.get(f"{BASE}/api/service/events").mock(side_effect=events)
    history = await LaravelClient(BASE, "s").stop_history(datetime(2026, 12, 22, 10, tzinfo=UTC))
    assert history == {4: {"initial_stop": 95.0, "moved_at": datetime(2026, 12, 22, 10, 5, tzinfo=UTC)}}
