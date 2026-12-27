"""HTTP client for the Laravel service endpoints (see docs/api-contract.md).

Laravel owns all business data; the agents read history from it and report back to it.
"""

import logging
import math
import re
from datetime import datetime, timedelta
from typing import TYPE_CHECKING

import httpx

from .kb import KnowledgeEntry

if TYPE_CHECKING:
    from ..departments.trading.desk_state import Proposal

log = logging.getLogger(__name__)

# What Laravel's url:http,https rule accepts for a headline link (plain ASCII, no spaces or brackets).
_WEB_URL = re.compile(r"https?://[A-Za-z0-9.-]+(:\d+)?(/([A-Za-z0-9\-._~!$&'()*+,;=:@/]|%[0-9A-Fa-f]{2})*)?([?#][A-Za-z0-9\-._~!$&'()*+,;=:@/?#%]*)?")


class PositionConflict(Exception):
    """The paper position is no longer open in Laravel (closed or reset in the meantime): reload the state."""


class PositionRejected(Exception):
    """Laravel's validation refused the write (halted account, stop on the wrong side, ...)."""


class RunGone(Exception):
    """The team run no longer takes updates in Laravel (unknown, timed out or already decided): stop working on it."""


def _decimal(value: float) -> str:
    """Prices, sizes and fees travel as plain decimal strings with Laravel's 8 decimals."""
    return f"{value:.8f}"


def _link(url: str | None) -> str | None:
    return url if url and len(url) <= 500 and _WEB_URL.fullmatch(url) else None


def _ratio(value: float) -> float:
    """Laravel takes 0..100; a wiped-out account has infinite exposure, which JSON cannot carry."""
    return 100.0 if math.isnan(value) else min(max(value, 0.0), 100.0)


class PilotMoved(Exception):
    """A person changed the pilot since it was read, or switched it off: drop the work and read again."""


class ReportRefused(Exception):
    """Laravel's contract check refused a report of the pilot; the old one stays."""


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

    @staticmethod
    def _position_reply(response: httpx.Response) -> dict:
        if response.status_code in (404, 409):
            raise PositionConflict(f"position is not open (HTTP {response.status_code})")
        if response.status_code == 422:
            try:
                message = str(response.json().get("message") or "")
            except (ValueError, AttributeError):
                message = ""
            raise PositionRejected(message or "rejected by the ledger")
        response.raise_for_status()
        return response.json()

    async def _post_json(self, path: str, body: dict) -> dict:
        return self._position_reply(await self._client.post(f"{self._base}{path}", json=body, headers=self._headers))

    async def _patch(self, path: str, body: dict) -> dict:
        return self._position_reply(await self._client.patch(f"{self._base}{path}", json=body, headers=self._headers))

    async def _put(self, path: str, body: dict, timeout: float | None = None) -> httpx.Response:
        options = {} if timeout is None else {"timeout": timeout}
        return await self._client.put(f"{self._base}{path}", json=body, headers=self._headers, **options)

    async def _put_run(self, path: str, body: dict) -> None:
        response = await self._put(path, body)
        if response.status_code in (404, 409):
            raise RunGone(f"HTTP {response.status_code}")
        response.raise_for_status()

    async def knowledge(self, audience: str | None = "public") -> list[KnowledgeEntry]:
        """Only what customers may see, unless an internal agent asks for all general entries with audience=None.

        Never holds the entries of a department: those are asked for by name, with department_knowledge."""
        return self._entries(await self._get("/api/service/knowledge", {"audience": audience} if audience else None))

    async def department_knowledge(self, department: str) -> list[KnowledgeEntry]:
        """The public general entries plus everything of one department. For its own team, never for an answer to a customer."""
        return self._entries(await self._get("/api/service/knowledge", {"department": department}))

    @staticmethod
    def _entries(reply: dict) -> list[KnowledgeEntry]:
        data = reply["data"]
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

    # --- team runs (Laravel owns the run; the agents report progress) ---------------------------------

    async def update_run(self, uuid: str, status: str, result: str | None = None, error: str | None = None) -> None:
        await self._put_run(f"/api/service/team-runs/{uuid}", {"status": status, "result": result, "error": error})

    async def update_step(self, uuid: str, position: int, role: str, agent: str, status: str, output: str | None = None,
                          verdict: str | None = None) -> None:
        await self._put_run(f"/api/service/team-runs/{uuid}/steps/{position}",
                            {"role": role, "agent": agent, "status": status, "output": output, "verdict": verdict})

    # --- the register and the paper trading ledger (fake money; Laravel does the arithmetic) ---------

    async def agents_registry(self) -> dict[str, bool]:
        """Agent slug -> switched on."""
        data = (await self._get("/api/service/agents"))["data"]
        return {str(a.get("slug") or a["key"].rsplit(".", 1)[-1]): bool(a["enabled"]) for a in data}

    async def trading_state(self) -> dict:
        return await self._get("/api/service/trading/state")

    async def open_position(self, proposal: "Proposal", entry_price: float, fee: float) -> int:
        reply = await self._post_json("/api/service/trading/positions", {
            "agent": proposal.agent,
            "pair": proposal.pair,
            "side": proposal.side,
            "size": _decimal(proposal.size),
            "entry_price": _decimal(entry_price),
            "stop_price": _decimal(proposal.stop),
            "target_price": None if proposal.target is None else _decimal(proposal.target),
            "fee": _decimal(fee),
            "reason": proposal.reason[:500],
        })
        return int(reply["id"])

    async def move_stop(self, id: int, stop: float, agent: str = "risk", reason: str | None = None) -> None:
        body = {"stop_price": _decimal(stop), "agent": agent}
        if reason:
            body["reason"] = reason[:500]
        await self._patch(f"/api/service/trading/positions/{id}", body)

    async def close_position(self, id: int, exit_price: float, fee: float, reason: str, agent: str | None = None) -> None:
        body = {"exit_price": _decimal(exit_price), "fee": _decimal(fee), "reason": reason[:500]}
        if agent:
            body["agent"] = agent
        await self._patch(f"/api/service/trading/positions/{id}", body)

    async def stop_history(self, since: datetime) -> dict[int, dict]:
        """Position id -> {initial_stop, moved_at}, from the activity log. The state only has the current stop;
        after a restart the engine needs the original one (for R) and the time of the move."""
        since -= timedelta(minutes=1)  # Laravel's timestamps have whole seconds
        history: dict[int, dict] = {}
        for event in await self.events(since, "trading.opened"):
            payload = event.get("payload") or {}
            if "position_id" in payload and "stop_price" in payload:
                history[int(payload["position_id"])] = {"initial_stop": float(payload["stop_price"]), "moved_at": None}
        for event in await self.events(since, "trading.stop_moved"):
            payload = event.get("payload") or {}
            if "position_id" in payload:
                entry = history.setdefault(int(payload["position_id"]), {"initial_stop": None, "moved_at": None})
                entry["moved_at"] = datetime.fromisoformat(event["created_at"])
        return history

    async def record_equity(self, equity: float) -> None:
        await self._post("/api/service/trading/equity", {"equity": f"{equity:.2f}"})

    async def halt(self, until: datetime, reason: str, agent: str = "risk", reset_at: str | None = None) -> None:
        """`reset_at` as read from the state: Laravel ignores a halt that was decided before a later reset."""
        await self._post("/api/service/trading/halt", {"until": until.isoformat(), "reason": reason[:500], "agent": agent,
                                                       "reset_at": reset_at})

    async def post_snapshot(self, marks: dict[str, float], news: dict | None, risk: dict | None,
                            marks_at: datetime | None = None) -> None:
        if news is not None:
            news = {**news, "headlines": [{**h, "url": _link(h.get("url"))} for h in news["headlines"]]}
        if risk is not None:
            risk = {k: _ratio(v) for k, v in risk.items()}
        await self._post("/api/service/trading/snapshot", {
            "marks": {pair: _decimal(price) for pair, price in marks.items()}, "news": news, "risk": risk,
            **({"marks_at": marks_at.isoformat()} if marks_at else {}),
        })

    async def replace_lab(self, made_at: datetime, results: list[dict]) -> None:
        """The strategy lab's whole set at once (a few MB, hence the longer timeout)."""
        body = {"made_at": made_at.isoformat(), "results": results}
        (await self._put("/api/service/trading/lab", body, timeout=60.0)).raise_for_status()

    async def replace_candle_stats(self, made_at: datetime, results: list[dict]) -> None:
        body = {"made_at": made_at.isoformat(), "results": results}
        (await self._put("/api/service/trading/candle-stats", body, timeout=60.0)).raise_for_status()

    # --- the Pilot and the jobs of the portal ---------------------------------------------------------

    async def pilot(self) -> dict:
        """running, revision, settings, state, decisions, instructions and started_at."""
        return await self._get("/api/service/trading/pilot")

    async def put_pilot(self, revision: int, state: dict, report: dict) -> int:
        response = await self._put("/api/service/trading/pilot", {"revision": revision, "state": state, "report": report}, timeout=60.0)
        if response.status_code == 409:
            raise PilotMoved(f"revision {revision} is no longer the latest")
        if response.status_code == 422:
            raise ReportRefused(response.text[:500])
        response.raise_for_status()
        return int(response.json()["revision"])

    async def update_job(self, uuid: str, status: str, progress: float | None = None, result: dict | None = None, error: str | None = None) -> None:
        """RunGone when Laravel no longer waits for this job."""
        body = {"status": status, "progress": progress, "result": result, "error": error}
        response = await self._put(f"/api/service/trading/jobs/{uuid}", {k: v for k, v in body.items() if v is not None}, timeout=60.0)
        if response.status_code in (404, 409):
            raise RunGone(f"HTTP {response.status_code}")
        response.raise_for_status()
