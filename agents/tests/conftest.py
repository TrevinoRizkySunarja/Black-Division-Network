"""A small in-memory stand-in for the Laravel service API, plus team builders."""

from datetime import UTC, datetime

import httpx
import pytest
import respx

from blackdivision.core.config import Settings
from blackdivision.core.laravel import LaravelClient
from blackdivision.core.llm import FakeProvider

BASE = "http://laravel.test"

KNOWLEDGE = [
    {"id": 1, "title": "Openingstijden", "body": "We zijn open van maandag tot en met vrijdag van 09:00 tot 18:00. Op zaterdag van 10:00 tot 16:00.", "category": "faq"},
    {"id": 2, "title": "Prijzen reparaties", "body": "Binnenband plakken kost 12,50 euro. Een kleine onderhoudsbeurt kost 45 euro.", "category": "pricing"},
    {"id": 3, "title": "Garantie", "body": "Op onze reparaties geven we 3 maanden garantie.", "category": "policy"},
]


class FakeLaravel:
    def __init__(self) -> None:
        self.events: list[dict] = []
        self.actions: list[dict] = []
        self.knowledge = list(KNOWLEDGE)
        self.knowledge_params: list[dict] = []

    def install(self, router: respx.MockRouter) -> None:
        router.get(f"{BASE}/api/service/knowledge").mock(side_effect=self._knowledge)
        router.get(f"{BASE}/api/service/events").mock(side_effect=self._list_events)
        router.post(f"{BASE}/api/service/events").mock(side_effect=self._store_event)
        router.post(f"{BASE}/api/service/actions").mock(side_effect=self._store_action)
        router.get(url__regex=rf"{BASE}/api/service/conversations/\d+").mock(
            return_value=httpx.Response(200, json={"data": {"id": 1, "status": "open", "messages": []}})
        )

    def _knowledge(self, request: httpx.Request) -> httpx.Response:
        self.knowledge_params.append(dict(request.url.params))
        return httpx.Response(200, json={"data": self.knowledge})

    def _list_events(self, request: httpx.Request) -> httpx.Response:
        wanted = request.url.params.get("type")
        since = datetime.fromisoformat(request.url.params["since"])
        data = [e for e in self.events if (not wanted or e["type"] == wanted) and datetime.fromisoformat(e["created_at"]) >= since]
        return httpx.Response(200, json={"data": data})

    def _store_event(self, request: httpx.Request) -> httpx.Response:
        import json

        body = json.loads(request.content)
        self.events.append({**body, "id": len(self.events) + 1, "created_at": datetime.now(UTC).isoformat()})
        return httpx.Response(201, json={"ok": True})

    def _store_action(self, request: httpx.Request) -> httpx.Response:
        import json

        self.actions.append(json.loads(request.content))
        return httpx.Response(201, json={"data": {"id": len(self.actions)}})

    def of_type(self, type: str) -> list[dict]:
        return [e for e in self.events if e["type"] == type]


@pytest.fixture
def laravel():
    fake = FakeLaravel()
    with respx.mock(assert_all_called=False) as router:
        fake.install(router)
        yield fake


@pytest.fixture
def settings() -> Settings:
    return Settings(_env_file=None, service_token="s", laravel_url=BASE)


@pytest.fixture
def team(laravel, settings):
    from blackdivision.team import build_team

    return build_team(settings, laravel=LaravelClient(BASE, "s"), llm=FakeProvider("nl"))
