from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Agent service settings, read from the environment / agents/.env."""

    # agents/.env is found no matter which folder the service is started from
    model_config = SettingsConfigDict(env_file=(Path(__file__).resolve().parents[3] / ".env", ".env"), extra="ignore")

    laravel_url: str = "http://127.0.0.1:8000"
    service_token: str
    llm_provider: Literal["fake", "anthropic"] = "fake"
    anthropic_api_key: str | None = None
    anthropic_model: str = "claude-opus-5-5"
    llm_daily_limit: int = 500
    confidence_threshold: float = 0.7
    kb_min_score: float = 0.0  # BM25 scores depend on corpus size; coverage + LLM check decide
    kb_cache_ttl: int = 60
    bus_timeout: float = 5.0
    business_language: Literal["nl", "en"] = "nl"
    predictor_llm_check: bool = True
    repeat_threshold: int = 3
    repeat_window_days: int = 7


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
