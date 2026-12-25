"""HTTP face of the agent team (contract: docs/api-contract.md). Run:

    uvicorn blackdivision.app:create_app --factory --port 8100
"""

import asyncio
import contextlib
import hmac
import logging
from collections.abc import AsyncIterator
from dataclasses import asdict
from datetime import UTC, date, datetime
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from .core.config import Settings, get_settings
from .departments.teams.prompts import Assignment
from .departments.teams.runner import TooBusy
from .departments.teams.texts import DEPARTMENTS
from .departments.trading.lab.service import daily_lab
from .departments.trading.loop import LoopStatus, desk_loop
from .departments.trading.loop import open_desk as open_trading_desk
from .team import Team, build_team

log = logging.getLogger(__name__)


class ChatIn(BaseModel):
    conversation_id: int
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=1000)


class ContactIn(BaseModel):
    submission_id: int
    name: str = Field(max_length=120)
    email: str = Field(max_length=190)
    message: str = Field(max_length=5000)


class ReportIn(BaseModel):
    date: date


class TeamRunIn(BaseModel):
    run_id: UUID
    department: str = Field(max_length=40)
    title: str = Field(min_length=1, max_length=300)
    brief: str = Field(min_length=1, max_length=4000)
    workflows: dict[str, str | None] = Field(default_factory=dict, max_length=20)

    @field_validator("department")
    @classmethod
    def _has_a_team(cls, value: str) -> str:
        if value not in DEPARTMENTS:  # trading too: its team works in the desk and the lab
            raise ValueError("this department has no team runs")
        return value


async def run_trading_desk(settings: Settings, open_desk, status: LoopStatus) -> None:
    """The paper desk as a background task. Whatever goes wrong here stays out of the chat endpoints."""
    try:
        async with open_desk(settings) as desk:
            await desk_loop(desk, status=status)
    except Exception:
        log.exception("the paper trading desk stopped")


async def run_strategy_lab(settings: Settings, run_lab) -> None:
    """The daily lab as its own task: whatever goes wrong here stays out of the desk and the chat."""
    try:
        await run_lab(settings)
    except Exception:
        log.exception("the strategy lab stopped")


async def stop_task(task: asyncio.Task | None) -> None:
    if task is not None:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


def create_app(team: Team | None = None, open_desk=open_trading_desk, run_lab=daily_lab) -> FastAPI:
    settings = get_settings() if team is None else None
    team = team or build_team(settings)  # type: ignore[arg-type]
    token = (settings.service_token if settings else None)

    def expected_token() -> str:
        return token if token is not None else get_settings_token(team)

    async def require_token(x_service_token: str = Header(default="")) -> None:
        if not hmac.compare_digest(x_service_token, expected_token()):
            raise HTTPException(status_code=401, detail="invalid service token")

    desk_settings = settings or team.commander.settings
    desk_task: asyncio.Task | None = None
    desk_status = LoopStatus()

    @contextlib.asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        nonlocal desk_task
        lab_task: asyncio.Task | None = None
        if desk_settings.trading_enabled:
            desk_status.started = datetime.now(UTC)
            desk_task = asyncio.create_task(run_trading_desk(desk_settings, open_desk, desk_status), name="trading-desk")
            if desk_settings.trading_lab_daily:  # its own task: it never delays the desk's minute
                lab_task = asyncio.create_task(run_strategy_lab(desk_settings, run_lab), name="strategy-lab")
        try:
            yield
        finally:
            await team.runs.close()
            await stop_task(lab_task)
            await stop_task(desk_task)

    app = FastAPI(title="Black Division agents", version="0.1.0", docs_url=None, redoc_url=None, lifespan=lifespan)
    secured = [Depends(require_token)]

    @app.get("/health")
    async def health() -> dict:
        if desk_task is None or desk_task.done():
            return {"status": "ok", "provider": team.provider_name, "trading": "off"}
        last = desk_status.last_ok
        return {"status": "ok", "provider": team.provider_name, "trading": desk_status.word(),
                "trading_last_tick": last.isoformat() if last else None}

    @app.post("/v1/chat", dependencies=secured)
    async def chat(body: ChatIn) -> dict:
        return asdict(await team.commander.handle_chat(body.conversation_id, body.session_id, body.message))

    @app.post("/v1/contact", dependencies=secured)
    async def contact(body: ContactIn) -> dict:
        return await team.commander.handle_contact(body.model_dump())

    @app.post("/v1/report", dependencies=secured)
    async def report(body: ReportIn) -> dict:
        return {"markdown": await team.commander.morning_report(body.date)}

    @app.post("/v1/team-runs", dependencies=secured, status_code=202)
    async def team_run(body: TeamRunIn) -> dict:
        workflows = {role: text[:20_000] for role, text in body.workflows.items() if text}
        try:
            team.runs.start(Assignment(str(body.run_id), body.department, body.title, body.brief, workflows))
        except TooBusy:
            raise HTTPException(status_code=503, detail="too many team runs, try again later") from None
        return {"run_id": str(body.run_id), "status": "accepted"}

    return app


def get_settings_token(team: Team) -> str:
    return team.commander.settings.service_token
