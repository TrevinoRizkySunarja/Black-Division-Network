"""In-memory stand-ins for the Laravel ledger client and the Kraken feed. No network."""

from datetime import UTC, datetime

from blackdivision.core.laravel import PositionConflict, PositionRejected
from blackdivision.departments.trading.feed import FeedError
from blackdivision.departments.trading.models import Candle, Quote

OPENED_BEFORE = "2025-12-22T09:00:00Z"  # before the first fixture candle
TRADING = ("entry", "scalper", "hedge", "risk", "exit", "news")


class FakeLedger:
    """Mirrors the service API: same method names as LaravelClient, ledger math as in the spec."""

    def __init__(self, cash: float = 10000.0, day_start: float = 10000.0, enabled: dict[str, bool] | None = None) -> None:
        self.cash = cash
        self.day_start = day_start
        self.halted = False
        self.reset_at: str | None = None
        self.positions: dict[int, dict] = {}
        self.registry = {slug: True for slug in TRADING} if enabled is None else dict(enabled)
        self.calls: list[tuple] = []
        self.events: list[dict] = []
        self.snapshots: list[dict] = []
        self.equity_points: list[float] = []
        self.conflict_ids: set[int] = set()
        self.reject_opens = False
        self.history: dict[int, dict] = {}
        self.opened_at = OPENED_BEFORE
        self.state_calls = 0
        self._next_id = 100

    def add(self, id: int, pair: str, side: str, size: float, entry: float, stop: float, agent: str = "entry",
            target: float | None = None, opened_at: str = OPENED_BEFORE) -> None:
        self.positions[id] = {"id": id, "pair": pair, "side": side, "agent": agent, "size": f"{size:.8f}",
                              "entry_price": f"{entry:.8f}", "stop_price": f"{stop:.8f}",
                              "target_price": None if target is None else f"{target:.8f}", "fees": "0.0000",
                              "open_reason": "fixture", "opened_at": opened_at}

    # --- the LaravelClient surface ---

    async def agents_registry(self) -> dict[str, bool]:
        return dict(self.registry)

    async def trading_state(self) -> dict:
        self.state_calls += 1
        return {
            "account": {"id": 1, "currency": "EUR", "starting_equity": "10000.00", "cash": f"{self.cash:.2f}",
                        "day_start_equity": f"{self.day_start:.2f}", "halted": self.halted,
                        "halted_until": None, "reset_at": self.reset_at},
            "positions_open": [dict(p) for p in sorted(self.positions.values(), key=lambda p: p["id"])],
        }

    async def open_position(self, proposal, entry_price: float, fee: float) -> int:
        self.calls.append(("open", proposal.agent, proposal.pair, proposal.side, entry_price, fee, proposal.size))
        if self.reject_opens or self.halted:
            raise PositionRejected("halted")
        sign = 1 if proposal.side == "long" else -1
        if min(round(v, 8) for v in (proposal.size, entry_price, proposal.stop)) < 1e-8:
            raise PositionRejected("below 0.00000001")
        if sign * (entry_price - proposal.stop) <= 0 or (proposal.target is not None and sign * (proposal.target - entry_price) <= 0):
            raise PositionRejected("stop or target on the wrong side")
        self._next_id += 1
        self.add(self._next_id, proposal.pair, proposal.side, proposal.size, entry_price, proposal.stop,
                 agent=proposal.agent, target=proposal.target, opened_at=self.opened_at)
        self.positions[self._next_id]["fees"] = f"{fee:.4f}"
        self.cash -= fee
        return self._next_id

    async def move_stop(self, id: int, stop: float, agent: str = "risk", reason: str | None = None) -> None:
        self.calls.append(("move", id, stop, agent))
        if id in self.conflict_ids or id not in self.positions:
            self.positions.pop(id, None)
            raise PositionConflict(str(id))
        old = float(self.positions[id]["stop_price"])
        if stop < old if self.positions[id]["side"] == "long" else stop > old:
            raise PositionRejected("a stop may only move towards the price")
        self.positions[id]["stop_price"] = f"{stop:.8f}"

    async def close_position(self, id: int, exit_price: float, fee: float, reason: str, agent: str | None = None) -> None:
        self.calls.append(("close", id, exit_price, fee, reason, agent))
        if id in self.conflict_ids or id not in self.positions:
            self.positions.pop(id, None)  # e.g. a reset closed it in the meantime
            raise PositionConflict(str(id))
        p = self.positions.pop(id)
        entry, size = float(p["entry_price"]), float(p["size"])
        gross = (exit_price - entry) * size if p["side"] == "long" else (entry - exit_price) * size
        self.cash += gross - fee

    async def stop_history(self, since: datetime) -> dict[int, dict]:
        return dict(self.history)

    async def record_equity(self, equity: float) -> None:
        self.calls.append(("equity", equity))
        self.equity_points.append(equity)

    async def halt(self, until: datetime, reason: str, agent: str = "risk", reset_at: str | None = None) -> None:
        self.calls.append(("halt", until, reason, agent))
        self.halt_reset_at = reset_at
        self.halted = True

    async def post_snapshot(self, marks: dict, news: dict | None, risk: dict | None, marks_at: datetime | None = None) -> None:
        self.calls.append(("snapshot",))
        self.snapshots.append({"marks": marks, "news": news, "risk": risk, "marks_at": marks_at})

    async def post_event(self, agent: str, type: str, summary: str, payload: dict | None = None) -> None:
        self.events.append({"agent": agent, "type": type, "summary": summary, "payload": payload})

    # --- helpers for assertions ---

    def of(self, kind: str) -> list[tuple]:
        return [c for c in self.calls if c[0] == kind]

    def events_of(self, type: str) -> list[dict]:
        return [e for e in self.events if e["type"] == type]


class FakeFeed:
    def __init__(self, candles: dict[str, list[Candle]], quotes: dict[str, Quote]) -> None:
        self.candles = candles
        self.quotes = quotes
        self.failing: set[str] = set()
        self.failing_quotes: set[str] = set()
        self.failing_candles: set[str] = set()

    async def ohlc(self, pair: str, interval: int = 1) -> list[Candle]:
        if pair in self.failing or pair in self.failing_candles:
            raise FeedError("EService:Unavailable")
        return list(self.candles[pair])

    async def quote(self, pair: str) -> Quote:
        if pair in self.failing or pair in self.failing_quotes:
            raise FeedError("EService:Unavailable")
        return self.quotes[pair]


def at(ts: int) -> datetime:
    return datetime.fromtimestamp(ts, UTC)
