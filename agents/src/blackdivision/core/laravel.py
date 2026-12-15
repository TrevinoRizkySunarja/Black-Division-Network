"""HTTP client for the Laravel service endpoints (see docs/api-contract.md).

Laravel owns all business data; the agents read history from it and report back to it.
"""

import logging
from datetime import datetime

import httpx

from .kb import KnowledgeEntry

log = logging.getLogger(__name__)


class LaravelClient:
    def __init__(self, base_url: str, token: str, client: httpx.AsyncClient | None = None) -> None:
        self._client = client or httpx.AsyncClient(timeout=10)
        self._base = base_url.rstrip("/")
        self._headers = {"X-Service-Token": token, "Accept": "application/json"}

    async def _get(self, path: str, params: dict | None = None) -> dict:
        response = await self._client.get(f"{self._base}{path}", params=params, headers=self._headers)
        response.raise_for_status()
        return response.json()

    async def _post(self, path: str, body: dict) -> None:
        response = await self._client.post(f"{self._base}{path}", json=body, headers=self._headers)
        response.raise_for_status()

    async def knowledge(self) -> list[KnowledgeEntry]:
        data = (await self._get("/api/service/knowledge"))["data"]
        return [KnowledgeEntry(int(e["id"]), str(e["title"]), str(e["body"]), str(e["category"])) for e in data]

    async def events(self, since: datetime, type: str | None = None) -> list[dict]:
        params = {"since": since.isoformat()}
        if type:
            params["type"] = type
        return (await self._get("/api/service/events", params))["data"]

    async def conversation(self, id: int) -> dict:
        return (await self._get(f"/api/service/conversations/{id}"))["data"]

    async def post_event(self, agent: str, type: str, summary: str, payload: dict | None = None) -> None:
        """Activity logging must never break the agents: network errors are logged and swallowed."""
        try:
            await self._post("/api/service/events", {"agent": agent, "type": type, "summary": summary[:500], "payload": payload})
        except httpx.HTTPError:
            log.warning("could not log event %s/%s", agent, type)

    async def propose_action(self, type: str, payload: dict, proposed_by: str, reason: str) -> None:
        await self._post("/api/service/actions", {"type": type, "payload": payload, "proposed_by": proposed_by, "reason": reason})
