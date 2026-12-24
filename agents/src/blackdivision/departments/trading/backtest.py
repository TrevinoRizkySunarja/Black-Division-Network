"""Replays the live Desk over the 1-minute candles Kraken still has (at most 720, 12 hours). Run:

    python -m blackdivision.departments.trading.backtest                      # BTC and ETH together
    python -m blackdivision.departments.trading.backtest --pair XBTEUR

It checks the rules; it promises nothing about the future. The agents, their order and the limits are the
live ones; only the ledger (in memory, same arithmetic as Laravel) and the clock are replaced.
"""

import argparse
import asyncio
import sys
from bisect import bisect_right
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal
from types import SimpleNamespace

import httpx

from ...core.config import Settings
from ...core.laravel import PositionConflict, PositionRejected
from .desk_state import Proposal, day_start, nl
from .engine import Desk
from .feed import PAIRS, FeedError, KrakenFeed
from .fills import fee, fill_price
from .models import Candle, Quote
from .netguard import GuardedClient
from .news import NewsWatch

START = Decimal("10000.00")
END = "einde backtest"
WINDOW = 720  # candles per request, as Kraken gives the live desk
AGENTS = ("risk", "exit", "news", "entry", "scalper", "hedge")
DISCLAIMER = "Papier, geen echt geld, geen advies"


@dataclass(frozen=True)
class Trade:
    agent: str
    pair: str
    side: str
    size: float
    entry: float
    exit: float
    fees: float
    pnl: float
    opened_at: datetime
    closed_at: datetime
    reason: str


@dataclass(frozen=True)
class BacktestResult:
    trades: int  # closed positions
    fees: float
    pnl: float  # after fees
    max_drawdown: float  # largest fall from a peak, as a fraction of that peak
    assumptions: list[str]
    log: list[Trade] = field(default_factory=list)
    events: list[str] = field(default_factory=list)  # halts and signals the scalper let go because of costs
    minutes: int = 0  # simulated minutes
    loud_minutes: int = 0  # of which no new position was allowed because of the tape


def _fee4(value: float) -> Decimal:
    return Decimal(repr(value)).quantize(Decimal("0.0001"), ROUND_CEILING)


def _price(value: float) -> Decimal:
    return Decimal(f"{value:.8f}")


def _down(value: Decimal, step: str = "0.01") -> Decimal:
    return value.quantize(Decimal(step), ROUND_FLOOR)


class MemoryLedger:
    """The service API in memory, booked like App\\Services\\Trading\\Ledger: fees round up, cash and P&L down."""

    def __init__(self, clock) -> None:
        self._clock = clock
        self.cash = START
        self.positions: dict[int, dict] = {}
        self.log: list[Trade] = []
        self.events: list[str] = []
        self.peak = START
        self.max_drawdown = 0.0
        self._points: list[tuple[datetime, Decimal]] = []
        self._halted_until: datetime | None = None
        self._last_id = 0
        self.loud_minutes = 0

    # --- bookkeeping ---

    def book_open(self, proposal: Proposal, price: float, fee_open: float) -> int:
        entry, stop, size = _price(price), _price(proposal.stop), _price(proposal.size)
        target = None if proposal.target is None else _price(proposal.target)
        sign = 1 if proposal.side == "long" else -1
        if size <= 0 or stop <= 0 or sign * (entry - stop) <= 0 or (target is not None and sign * (target - entry) <= 0):
            raise PositionRejected("size, stop or target is not valid")
        if self._halted():
            raise PositionRejected("halted")
        charged = _fee4(fee_open)
        self._last_id += 1
        self.positions[self._last_id] = {
            "id": self._last_id, "pair": proposal.pair, "side": proposal.side, "agent": proposal.agent, "size": size,
            "entry_price": entry, "stop_price": stop,
            "target_price": target,
            "fees": charged, "opened_at": self._clock(),
        }
        self.cash = _down(self.cash - charged)
        return self._last_id

    def book_close(self, id: int, price: float, fee_close: float, reason: str) -> None:
        p = self.positions.pop(id, None)
        if p is None:
            raise PositionConflict(str(id))
        exit_price, charged = _price(price), _fee4(fee_close)
        gross = self._gross(p, exit_price)
        self.cash = _down(self.cash + gross - charged)
        fees = p["fees"] + charged
        self.log.append(Trade(p["agent"], p["pair"], p["side"], float(p["size"]), float(p["entry_price"]), float(exit_price),
                              float(fees), float(_down(gross - fees, "0.0001")), p["opened_at"], self._clock(), reason))

    def mark(self, marks: dict[str, float]) -> None:
        equity = self.cash + sum(
            (self._gross(p, _price(marks[p["pair"]])) for p in self.positions.values() if p["pair"] in marks), Decimal(0))
        self.peak = max(self.peak, equity)
        self.max_drawdown = max(self.max_drawdown, float((self.peak - equity) / self.peak))

    @staticmethod
    def _gross(p: dict, price: Decimal) -> Decimal:
        move = price - p["entry_price"] if p["side"] == "long" else p["entry_price"] - price
        return move * p["size"]

    def _halted(self) -> bool:
        return self._halted_until is not None and self._clock() < self._halted_until

    # --- the LaravelClient methods the Desk uses ---

    async def agents_registry(self) -> dict[str, bool]:
        return dict.fromkeys(AGENTS, True)

    async def trading_state(self) -> dict:
        midnight = day_start(self._clock())
        today = [equity for at, equity in self._points if at >= midnight]
        before = self._points[-1][1] if self._points else START
        return {
            "account": {"cash": str(self.cash), "day_start_equity": str(today[0] if today else before), "halted": self._halted()},
            "positions_open": [{**p, "opened_at": p["opened_at"].isoformat()} for p in self.positions.values()],
        }

    async def stop_history(self, since: datetime) -> dict[int, dict]:
        return {}  # one process from start to end: the Desk remembers its own stops

    async def open_position(self, proposal: Proposal, entry_price: float, fee: float) -> int:
        return self.book_open(proposal, entry_price, fee)

    async def close_position(self, id: int, exit_price: float, fee: float, reason: str, agent: str | None = None) -> None:
        self.book_close(id, exit_price, fee, reason)

    async def move_stop(self, id: int, stop: float, agent: str = "risk", reason: str | None = None) -> None:
        if id not in self.positions:
            raise PositionConflict(str(id))
        p, new = self.positions[id], _price(stop)
        if new < p["stop_price"] if p["side"] == "long" else new > p["stop_price"]:
            raise PositionRejected("a stop may only move towards the price")
        p["stop_price"] = new

    async def halt(self, until: datetime, reason: str, agent: str = "risk", reset_at: str | None = None) -> None:
        self._halted_until = until
        self.events.append(f"{self._clock():%H:%M} UTC gestopt voor vandaag: {reason}")

    async def record_equity(self, equity: float) -> None:
        self._points.append((self._clock(), Decimal(f"{equity:.2f}")))

    async def post_snapshot(self, marks: dict[str, float], news: dict | None, risk: dict | None, marks_at: datetime | None = None) -> None:
        self.mark(marks)
        self.loud_minutes += bool(news and news["state"] == "loud")

    async def post_event(self, agent: str, type: str, summary: str, payload: dict | None = None) -> None:
        self.events.append(f"{self._clock():%H:%M} UTC {agent}: {summary}")


class ReplayFeed:
    """Shows only the candles that were finished at the simulated time."""

    def __init__(self, candles: dict[str, list[Candle]], spread: float, clock) -> None:
        self._candles = candles
        self._ends = {pair: [c.ts + 60 for c in rows] for pair, rows in candles.items()}
        self._spread = spread
        self._clock = clock

    def _finished(self, pair: str) -> int:
        return bisect_right(self._ends[pair], self._clock().timestamp())

    async def ohlc(self, pair: str, interval: int = 1) -> list[Candle]:
        n = self._finished(pair)
        return self._candles[pair][max(0, n - WINDOW):n]

    async def quote(self, pair: str) -> Quote:
        n = self._finished(pair)
        if n == 0:
            raise FeedError("no price yet")
        close = self._candles[pair][n - 1].close
        return Quote(bid=close * (1 - self._spread / 2), ask=close * (1 + self._spread / 2))


def assumptions(pairs: list[str], fee_rate: float, spread: float) -> list[str]:
    news = "Nieuws: er is geen archief van koppen, dus alleen de koersuitslag van BTC maakt de markt luid."
    if "BTC/EUR" not in pairs:
        news = "Nieuws: zonder BTC-candles valt de regel voor de koersuitslag weg; de markt telt altijd als rustig."
    return [
        f"{DISCLAIMER}.",
        "Candles van 1 minuut van Kraken, hooguit 720 (12 uur); 5 minuten wordt daaruit opgebouwd.",
        "De eerste ruim 4 uur zijn nodig om EMA50 op 5 minuten op te bouwen; Entry handelt dan nog niet.",
        f"Koop en verkoop tegen de slotkoers plus of min een halve spread (spread {nl(spread * 100, 3)}%); de echte spread wisselt.",
        f"Fee {nl(fee_rate * 100, 3)}% per kant.",
        "Een stop vult op de stop, of op de opening als de koers eroverheen sprong; geen extra slippage.",
        news,
        "Shorts zijn gesimuleerd, zonder financieringskosten.",
        "Wat aan het eind nog openstaat, wordt gesloten tegen de laatste koers, met fee.",
        "Een halve dag aan candles zegt niets over de toekomst.",
    ]


async def simulate(candles1: dict[str, list[Candle]] | list[Candle], fee_rate: float, spread: float = 0.0005,
                   correlation: float = 0.8, spike: float = 3.0, spike_minutes: int = 60) -> BacktestResult:
    series = candles1 if isinstance(candles1, dict) else {"BTC/EUR": candles1}
    pairs = list(series)
    now = datetime.fromtimestamp(0, UTC)

    def clock() -> datetime:
        return now

    ledger = MemoryLedger(clock)
    feed = ReplayFeed(series, spread, clock)
    settings = SimpleNamespace(trading_pairs=pairs, trading_fee_rate=fee_rate, trading_correlation=correlation,
                               trading_news_interval=300)
    news = NewsWatch(None, [], spike=spike, spike_window=timedelta(minutes=spike_minutes))
    desk = Desk(ledger, feed, news, settings, clock=clock)

    stamps = sorted({c.ts for rows in series.values() for c in rows})
    for ts in stamps:
        now = datetime.fromtimestamp(ts, UTC) + timedelta(seconds=65)  # live: five seconds after the close
        await desk.tick()

    for p in list(ledger.positions.values()):
        price = fill_price(p["side"], "close", await feed.quote(p["pair"]))
        ledger.book_close(p["id"], price, fee(price * float(p["size"]), fee_rate), END)
    ledger.mark({})
    return BacktestResult(
        trades=len(ledger.log),
        fees=sum(t.fees for t in ledger.log),
        pnl=float(ledger.cash - START),
        max_drawdown=ledger.max_drawdown,
        assumptions=assumptions(pairs, fee_rate, spread),
        log=ledger.log,
        events=ledger.events,
        minutes=len(stamps),
        loud_minutes=ledger.loud_minutes,
    )


def run(candles1: dict[str, list[Candle]] | list[Candle], fee_rate: float, spread: float = 0.0005,
        correlation: float = 0.8, spike: float = 3.0, spike_minutes: int = 60) -> BacktestResult:
    """`candles1`: 1-minute candles per pair; a plain list counts as BTC/EUR."""
    return asyncio.run(simulate(candles1, fee_rate, spread, correlation, spike, spike_minutes))


async def fetch_history(pairs: list[str]) -> dict[str, list[Candle]]:
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        feed = KrakenFeed(GuardedClient(client, []))
        return {pair: await feed.ohlc(pair) for pair in pairs}


def report(result: BacktestResult, candles: dict[str, list[Candle]]) -> str:
    lines = ["Aannames"]
    lines += [f"- {a}" for a in result.assumptions]
    lines += ["", "Periode"]
    for pair, rows in candles.items():
        if rows:
            first, last = (datetime.fromtimestamp(ts, UTC) for ts in (rows[0].ts, rows[-1].ts + 60))
            move = (rows[-1].close / rows[0].open - 1) * 100
            lines.append(f"- {pair}: {len(rows)} candles, {first:%Y-%m-%d %H:%M} tot {last:%Y-%m-%d %H:%M} UTC, koers {nl(move)}%")
    lines += ["", "Trades"]
    for t in result.log:
        lines.append(f"- {t.opened_at:%H:%M}-{t.closed_at:%H:%M} UTC {t.agent} {t.side} {t.pair}: {nl(t.size, 6)} @ {nl(t.entry)} -> "
                     f"{nl(t.exit)}, fees {nl(t.fees)}, resultaat {nl(t.pnl)} ({t.reason})")
    if not result.log:
        lines.append("- geen")
    lines += [f"- {e}" for e in result.events]
    lines += [
        "",
        "Resultaat",
        f"- trades: {result.trades} ({sum(t.pnl > 0 for t in result.log)} met winst)",
        f"- fees: EUR {nl(result.fees)}",
        f"- winst of verlies na fees: EUR {nl(result.pnl)} op EUR {nl(float(START))}",
        f"- grootste daling vanaf een piek: {nl(result.max_drawdown * 100)}%",
        DISCLAIMER,
    ]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    # The ledger is in memory, so the service token is never used; it only has to pass validation.
    settings = Settings(service_token="backtest-has-no-ledger-so-this-is-unused")
    names = {kraken: pair for pair, kraken in PAIRS.items()}
    parser = argparse.ArgumentParser(description="Replay the paper trading desk over Kraken's last 12 hours.")
    parser.add_argument("--pair", action="append", choices=sorted(names), help="Kraken pair; repeat for more (default: all)")
    parser.add_argument("--fee", type=float, default=settings.trading_fee_rate, help="fee per side, e.g. 0.0025")
    parser.add_argument("--spread", type=float, default=settings.trading_backtest_spread, help="full spread, e.g. 0.0005")
    args = parser.parse_args(argv)
    if args.fee < 0 or args.spread < 0:
        parser.error("fee and spread cannot be negative")
    try:
        candles = asyncio.run(fetch_history([names[p] for p in args.pair or names]))
    except FeedError as exc:
        print(f"Geen koersdata van Kraken: {exc}", file=sys.stderr)
        return 1
    result = run(candles, args.fee, args.spread, settings.trading_correlation, settings.trading_spike_factor, settings.trading_spike_minutes)
    print(report(result, candles))
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
