from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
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
    llm_team_share: float = Field(default=0.6, ge=0, le=1)  # team runs stop here; the rest is for the live chat
    confidence_threshold: float = 0.7
    kb_min_score: float = 0.0  # BM25 scores depend on corpus size; coverage + LLM check decide
    kb_cache_ttl: int = 60
    bus_timeout: float = 20.0  # one agent hop, including a model call
    llm_timeout: float = 15.0  # per Claude request; Laravel waits BD_AGENTS_TIMEOUT (45 s) in total
    llm_team_timeout: float = 180.0  # per Claude request in a team run: long texts, nobody waits in a chat window
    team_max_runs: int = 2  # team runs at the same time; more wait their turn
    team_max_waiting: int = 8  # above this POST /v1/team-runs answers 503
    team_max_wait: float = 600.0  # seconds in the queue; Laravel gives up on a silent run after 15 minutes
    environment: str = "local"
    business_language: Literal["nl", "en"] = "nl"
    predictor_llm_check: bool = True
    repeat_threshold: int = 3
    repeat_window_days: int = 7
    # Paper trading desk (departments/trading). Paper only: public market data, no keys, no orders.
    trading_enabled: bool = False
    trading_fee_rate: float = 0.0025  # per side, on the notional
    trading_rss_feeds: list[str] = ["https://www.coindesk.com/arc/outboundfeeds/rss/", "https://cointelegraph.com/rss"]
    trading_pairs: list[str] = ["BTC/EUR", "ETH/EUR"]
    trading_correlation: float = 0.8  # ETH counted at this fraction of BTC exposure (fixed, not computed)
    trading_backtest_spread: float = 0.0005  # backtest fills at close +/- half of this
    trading_news_interval: int = 300  # seconds between RSS polls
    trading_spike_factor: float = 3.0  # a 1-minute BTC range above this many medians makes the tape loud
    trading_spike_minutes: int = 30  # ... for this long (a headline counts for 60); see docs/trading-rule-study.md
    trading_lab_daily: bool = True  # run the strategy lab once a day next to the desk (only when the desk is on)

    @model_validator(mode="after")
    def _refuse_unsafe_token(self) -> "Settings":
        """Outside local/testing the shared secret must be random and long (OWASP A05/A07)."""
        if self.environment not in ("local", "testing"):
            if self.service_token.startswith("change-me") or len(self.service_token) < 32:
                raise ValueError("SERVICE_TOKEN must be a random value of at least 32 characters")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
