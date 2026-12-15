"""HTTP face of the agent team (contract: docs/api-contract.md). Run:

    uvicorn blackdivision.app:create_app --factory --port 8100
"""

import hmac
from dataclasses import asdict
from datetime import date

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .core.config import get_settings
from .team import Team, build_team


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


def create_app(team: Team | None = None) -> FastAPI:
    settings = get_settings() if team is None else None
    team = team or build_team(settings)  # type: ignore[arg-type]
    token = (settings.service_token if settings else None)

    def expected_token() -> str:
        return token if token is not None else get_settings_token(team)

    async def require_token(x_service_token: str = Header(default="")) -> None:
        if not hmac.compare_digest(x_service_token, expected_token()):
            raise HTTPException(status_code=401, detail="invalid service token")

    app = FastAPI(title="Black Division agents", version="0.1.0", docs_url=None, redoc_url=None)
    secured = [Depends(require_token)]

    @app.get("/health")
    async def health() -> dict:
        return {"status": "ok", "provider": team.provider_name}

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
