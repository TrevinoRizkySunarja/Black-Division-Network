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

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .core.config import Settings, get_settings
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


async def run_trading_desk(settings: Settings, open_desk, status: LoopStatus) -> None:
    """The paper desk as a background task. Whatever goes wrong here stays out of the chat endpoints."""
    try:
        async with open_desk(settings) as desk:
            await desk_loop(desk, status=status)
    except Exception:
        log.exception("the paper trading desk stopped")


def create_app(team: Team | None = None, open_desk=open_trading_desk) -> FastAPI:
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
        if desk_settings.trading_enabled:
            desk_status.started = datetime.now(UTC)
            desk_task = asyncio.create_task(run_trading_desk(desk_settings, open_desk, desk_status), name="trading-desk")
        try:
            yield
        finally:
            if desk_task is not None:
                desk_task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await desk_task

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

    return app


def get_settings_token(team: Team) -> str:
    return team.commander.settings.service_token
