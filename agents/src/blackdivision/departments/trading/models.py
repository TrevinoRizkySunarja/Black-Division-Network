"""Value types shared by the desk: candles, quotes and open paper positions."""

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Candle:
    ts: int  # open time, epoch seconds (UTC)
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass(frozen=True)
class Quote:
    bid: float
    ask: float

    @property
    def mid(self) -> float:
        return (self.bid + self.ask) / 2

    @property
    def spread_rate(self) -> float:
        """Spread as a fraction of the mid price."""
        return (self.ask - self.bid) / self.mid


@dataclass
class Position:
    id: int
    pair: str
    side: str  # "long" | "short"
    agent: str  # slug of the agent that opened it
    size: float
    entry_price: float
    stop_price: float
    target_price: float | None
    fees: float
    opened_at: datetime
    initial_stop: float | None = None  # the stop at open; R stays defined after a break-even move

    @property
    def risk_per_unit(self) -> float:
        stop = self.initial_stop if self.initial_stop is not None else self.stop_price
        return abs(self.entry_price - stop)

    def r_multiple(self, mark: float) -> float:
        """Open profit in units of the initial risk; 0.0 when that risk is unknown (stop already at entry)."""
        risk = self.risk_per_unit
        if risk <= 0:
            return 0.0
        move = mark - self.entry_price if self.side == "long" else self.entry_price - mark
        return move / risk

    def unrealised(self, mark: float) -> float:
        move = mark - self.entry_price if self.side == "long" else self.entry_price - mark
        return move * self.size

    @property
    def is_hedge(self) -> bool:
        return self.agent == "hedge"
