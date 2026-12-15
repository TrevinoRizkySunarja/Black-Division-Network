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
    assert r.json() == {"status": "ok", "provider": "fake"}
