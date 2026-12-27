import asyncio
from contextlib import asynccontextmanager

from fastapi.testclient import TestClient

from blackdivision.app import create_app

H = {"X-Service-Token": "s"}


def client(team) -> TestClient:
    return TestClient(create_app(team))


def test_app_rejects_bad_token(team):
    c = client(team)
    assert c.post("/v1/chat", json={"conversation_id": 1, "session_id": "s", "message": "hoi"}).status_code == 401
    r = c.post("/v1/chat", json={"conversation_id": 1, "session_id": "s", "message": "hoi"}, headers={"X-Service-Token": "wrong"})
    assert r.status_code == 401
    assert r.json() == {"detail": "invalid service token"}


def test_app_chat_matches_contract_shape(team):
    r = client(team).post("/v1/chat", json={"conversation_id": 1, "session_id": "s", "message": "Wanneer zijn jullie open?"}, headers=H)
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"decision", "reply", "confidence", "flags", "suggested_reply"}
    assert body["decision"] == "answer"


def test_app_validates_input(team):
    r = client(team).post("/v1/chat", json={"conversation_id": 1, "session_id": "s", "message": "x" * 1001}, headers=H)
    assert r.status_code == 422


def test_contact_and_report_endpoints(team):
    c = client(team)
    contact = c.post("/v1/contact", json={"submission_id": 1, "name": "Sam", "email": "sam@example.test", "message": "Vraag"}, headers=H)
    assert contact.status_code == 200 and set(contact.json()) == {"suggested_reply", "flags"}
    report = c.post("/v1/report", json={"date": "2026-12-15"}, headers=H)
    assert report.status_code == 200 and report.json()["markdown"].startswith("# Rapport")


def test_health_reports_provider(team):
    r = client(team).get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "provider": "fake", "trading": "off"}


# --- the paper trading desk in the lifespan ---------------------------------------------------------


class DeskSpy:
    """A desk whose ticks we can count; stands in for the real one (no network)."""

    def __init__(self, error: Exception | None = None) -> None:
        self.error = error
        self.opened = 0
        self.closed = 0

    @asynccontextmanager
    async def open(self, settings):
        self.opened += 1
        try:
            if self.error:
                raise self.error
            yield self
        finally:
            self.closed += 1

    async def tick(self):
        await asyncio.sleep(0)


def test_health_reports_trading_off_by_default(team):
    spy = DeskSpy()
    with TestClient(create_app(team, open_desk=spy.open)) as c:
        assert c.get("/health").json()["trading"] == "off"
    assert spy.opened == 0  # the default starts nothing


def test_trading_desk_runs_during_the_lifespan_and_stops_cleanly(team):
    team.commander.settings.trading_enabled = True
    spy = DeskSpy()
    app = create_app(team, open_desk=spy.open)
    with TestClient(app) as c:
        assert c.get("/health").json()["trading"] == "running"
        assert spy.opened == 1
    assert spy.closed == 1  # its HTTP clients are closed too
    assert TestClient(app).get("/health").json()["trading"] == "off"


def test_broken_desk_does_not_touch_the_chat(team):
    team.commander.settings.trading_enabled = True
    with TestClient(create_app(team, open_desk=DeskSpy(RuntimeError("no desk")).open)) as c:
        chat = c.post("/v1/chat", json={"conversation_id": 1, "session_id": "s", "message": "Wanneer zijn jullie open?"}, headers=H)
        assert chat.status_code == 200
        assert c.get("/health").json() == {"status": "ok", "provider": "fake", "trading": "off"}


def test_the_strategy_lab_runs_next_to_the_desk_and_stops_with_it(team):
    seen: list[str] = []

    async def lab(settings):
        seen.append("started")
        try:
            await asyncio.Event().wait()
        finally:
            seen.append("stopped")

    team.commander.settings.trading_enabled = True
    with TestClient(create_app(team, open_desk=DeskSpy().open, run_lab=lab)) as c:
        assert c.get("/health").json()["trading"] == "running"
        assert seen == ["started"]
    assert seen == ["started", "stopped"]

    team.commander.settings.trading_lab_daily = False
    with TestClient(create_app(team, open_desk=DeskSpy().open, run_lab=lab)) as c:
        c.get("/health")
    assert len(seen) == 2


def test_the_pilot_runs_next_to_the_desk_and_stops_with_it(team):
    seen: list[str] = []

    async def pilot(settings, llm):
        assert llm is team.llm
        seen.append("started")
        try:
            await asyncio.Event().wait()
        finally:
            seen.append("stopped")

    with TestClient(create_app(team, open_desk=DeskSpy().open, run_pilot_loop=pilot)) as c:
        c.get("/health")
    assert seen == []  # off by default, like the desk
    team.commander.settings.trading_enabled = True
    with TestClient(create_app(team, open_desk=DeskSpy().open, run_pilot_loop=pilot)) as c:
        assert c.get("/health").json()["trading"] == "running" and seen == ["started"]
    assert seen == ["started", "stopped"]

    async def broken(settings, llm):
        raise RuntimeError("no pilot")

    with TestClient(create_app(team, open_desk=DeskSpy().open, run_pilot_loop=broken)) as c:
        assert c.get("/health").json()["trading"] == "running"


def test_a_broken_lab_does_not_touch_the_desk(team):
    async def lab(settings):
        raise RuntimeError("no lab")

    team.commander.settings.trading_enabled = True
    with TestClient(create_app(team, open_desk=DeskSpy().open, run_lab=lab)) as c:
        assert c.get("/health").json()["trading"] == "running"
