"""What a person may set, and between which limits. Laravel checks the same limits; both do."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ..feed import MARKETS
from ..lab.data import kind
from ..lab.strategies import STRATEGIES

STYLES = {"day": {"crypto": "15m", "stocks": "1h"}, "swing": {"crypto": "4h", "stocks": "1d"}, "position": {"crypto": "1d", "stocks": "1d"}}
SLOWER = {"crypto": {"15m": "1h", "1h": "4h", "4h": "1d"}, "stocks": {"1h": "1d"}}

# The three starting points of the portal. They only set the risk.
RISK = {
    "voorzichtig": {"risk_per_trade": 0.0025, "max_exposure": 0.25, "max_positions": 2, "daily_loss": 0.01, "max_drawdown": 0.08},
    "gewoon": {"risk_per_trade": 0.005, "max_exposure": 0.5, "max_positions": 3, "daily_loss": 0.02, "max_drawdown": 0.15},
    "ruim": {"risk_per_trade": 0.01, "max_exposure": 1.0, "max_positions": 5, "daily_loss": 0.04, "max_drawdown": 0.25},
}


class PilotSettings(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, allow_inf_nan=False)

    budget: int = Field(default=10_000, ge=1000, le=100_000)
    markets: tuple[str, ...] = Field(default=("BTC/EUR", "ETH/EUR"), min_length=1, max_length=len(MARKETS))
    style: Literal["day", "swing", "position"] = "swing"
    strategies: tuple[str, ...] = Field(default=("ema_trend", "donchian", "rsi_pullback", "macd", "inside_bar"), min_length=1, max_length=len(STRATEGIES))
    shorts: bool = False
    risk_per_trade: float = Field(default=0.005, ge=0.0025, le=0.01)
    max_exposure: float = Field(default=0.5, ge=0.1, le=1.0)
    max_positions: int = Field(default=3, ge=1, le=6)
    daily_loss: float = Field(default=0.02, ge=0.01, le=0.05)
    max_drawdown: float = Field(default=0.15, ge=0.05, le=0.30)
    evidence: Literal["explore", "strict"] = "explore"
    adjust: Literal["auto", "ask"] = "auto"
    review_every: Literal["day", "week"] = "day"

    @field_validator("markets")
    @classmethod
    def _known_markets(cls, value: tuple[str, ...]) -> tuple[str, ...]:
        if unknown := [m for m in value if m not in MARKETS]:
            raise ValueError(f"unknown market {unknown[0]}")
        return cls._once(value)

    @field_validator("strategies")
    @classmethod
    def _known_rules(cls, value: tuple[str, ...]) -> tuple[str, ...]:
        if unknown := [s for s in value if s not in STRATEGIES]:
            raise ValueError(f"unknown rule {unknown[0]}")
        return cls._once(value)

    @staticmethod
    def _once(value: tuple[str, ...]) -> tuple[str, ...]:
        if len(set(value)) != len(value):
            raise ValueError("a value is used twice")
        return value

    @model_validator(mode="after")
    def _something_to_do(self) -> "PilotSettings":
        if self.style != "day" and all(STRATEGIES[s].timeframes for s in self.strategies):
            raise ValueError("these rules only work with style day")
        return self

    def timeframe(self, market: str) -> str:
        return STYLES[self.style][kind(market)]

    def data(self) -> dict:
        """As Laravel sends and stores it."""
        return self.model_dump(mode="json")


def slower(market: str, timeframe: str) -> str | None:
    return SLOWER[kind(market)].get(timeframe)
