"""The Desk: one tick per minute, in a fixed order, so Risk always acts before anyone else.

    registry + ledger state -> candles and quotes -> Risk (stops, break-even) -> Exit -> daily halt
    -> News -> Entry -> Scalper -> Hedge -> equity point (every 5 minutes) -> snapshot

Paper only: the desk reads public prices and writes to the paper ledger in Laravel, which does the money
arithmetic. After every batch of writes the state is read back, so Laravel stays the source of truth.
Laravel also logs every open, close, stop move, halt and loud/quiet change itself. The desk only posts what
Laravel cannot know: trading.feed_error (once per outage) and trading.scalper_blocked (at most hourly).

Honest results:
- fills are at the real bid/ask of this tick, plus the fee;
- a stop is checked against every candle since the previous check, also the minutes that were missed by
  an outage, a back-off or a restart, and it fills at the stop or at a worse gap open;
- profit is never taken on an old quote, and nothing opens on stale data.
"""

import logging
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta

import httpx

from ...core.laravel import PositionConflict, PositionRejected
from .desk_state import Close, DeskState, Proposal, next_day_start
from .entry import Entry
from .exit import Exit
from .feed import FeedError, resample
from .fills import fee, fill_price
from .hedge import Hedge
from .indicators import atr
from .models import Candle, Position, Quote
from .news import NewsWatch
from .risk import Risk
from .scalper import COST_NOTE, Scalper

log = logging.getLogger(__name__)

STALE_AFTER = timedelta(minutes=3)
MINUTE_MISSING = 60  # seconds since the newest candle closed: from here on a finished minute is missing
EQUITY_EVERY = 300  # seconds
NEWS_PAIR = "BTC/EUR"  # the range-spike rule looks at BTC
WIDER = (5, 60, 1440)  # Kraken intervals (minutes) to look back further than 720 one-minute candles
MAX_ROWS = 700


@dataclass
class TickResult:
    opened: int = 0
    closed: int = 0
    moved: int = 0
    skipped: list[str] = field(default_factory=list)


@dataclass
class _Market:
    """What the feed gave this tick. `candles` and `quotes` hold only what was fetched just now."""

    candles: dict[str, list[Candle]] = field(default_factory=dict)
    quotes: dict[str, Quote] = field(default_factory=dict)
    stale: set[str] = field(default_factory=set)
    _fives: dict[str, list[Candle]] = field(default_factory=dict)

    def fives(self, pair: str) -> list[Candle]:
        if pair not in self._fives:
            self._fives[pair] = resample(self.candles[pair], 5)
        return self._fives[pair]

    def tradable(self, pair: str) -> bool:
        return pair not in self.stale and pair in self.quotes and pair in self.candles


class Desk:
    def __init__(self, laravel, feed, news: NewsWatch, settings, clock: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        self._laravel = laravel
        self._feed = feed
        self._news = news
        self._clock = clock
        self._pairs: list[str] = list(settings.trading_pairs)
        self._fee_rate: float = settings.trading_fee_rate
        self._news_interval = timedelta(seconds=settings.trading_news_interval)

        self.risk = Risk(correlation=settings.trading_correlation)
        self.exit = Exit()
        self.entry = Entry()
        self.scalper = Scalper(self._fee_rate)
        self.hedge = Hedge(correlation=settings.trading_correlation)

        # Memory between ticks. Everything about money lives in Laravel; losing this only costs a re-read.
        self._quotes: dict[str, Quote] = {}  # last known, for stops and marks during an outage
        self._quoted_at: dict[str, datetime] = {}
        self._candles: dict[str, list[Candle]] = {}  # last known, for the news spike rule
        self._outage: set[str] = set()
        self._initial_stop: dict[int, float | None] = {}
        self._checked_from: dict[int, float] = {}  # position -> stops are checked up to this moment (epoch)
        self._entry_bar: dict[str, int] = {}
        self._scalp_bar: dict[str, int] = {}
        self._scalps: deque[datetime] = deque()
        self._cost_note_at: datetime | None = None
        self._news_polled_at: datetime | None = None
        self._news_down = False
        self._equity_bucket: int | None = None
        self._reset_at: str | None = None

    async def tick(self) -> TickResult:
        now = self._clock()
        result = TickResult()
        enabled = await self._laravel.agents_registry()
        market = await self._fetch(now, result)
        state = await self._load(enabled, market)
        done: set[int] = set()  # one close per position per tick; Risk decides first, so its reason wins

        # 1. Risk protects every open position, whoever opened it and whether or not that agent is on.
        stops, unverified = await self._stops(state, market, result)
        state = await self._close(stops, state, market, done, result)
        # A minute nobody has seen may have crashed through the stop. Until it is there, no stop moves to
        # break-even and no profit is taken: judging that minute by a raised stop would flatter the result.
        done |= unverified | {p.id for p in state.positions if self._minute_missing(p.pair, market, now)}
        exits: list[Close] = []
        if enabled.get("exit"):
            # Profit is only taken at a price of this minute, once every candle was checked for the stop.
            fresh = replace(state, positions=[p for p in state.positions if market.tradable(p.pair) and p.id not in done])
            exits = self.exit.decide(fresh, {pair: market.fives(pair) for pair in market.candles})
        state = await self._move_stops(state, market, done | {c.position_id for c in exits}, result)

        # 2. Exit.
        state = await self._close(exits, state, market, done, result)

        # 3. The daily loss limit.
        if self.risk.must_halt(state) and not state.halted:
            used = f"{self.risk.daily_loss_used(state) * 100:.1f}".replace(".", ",")
            await self._laravel.halt(next_day_start(now), f"dagverlies {used}% (grens 3%)", agent="risk", reset_at=self._reset_at)
            state.halted = True

        # 4. News: quiet or loud.
        if await self._poll_news(now, result):
            market.quotes.update(await self._fetch_quotes([p for p in self._pairs if p in market.quotes]))
        news = self._news.state(now, self._candles.get(NEWS_PAIR, []))
        state.news_loud = news["state"] == "loud"

        # 5. New positions. Without Risk and News on watch nobody opens anything.
        watched = bool(enabled.get("risk") and enabled.get("news"))
        if not watched:
            result.skipped.append("geen nieuwe posities: Risk of News staat uit")
        for agent in ("entry", "scalper", "hedge"):
            if not enabled.get(agent):
                result.skipped.append(f"{agent} staat uit")
        if watched and enabled.get("entry"):
            state = await self._entries(now, state, market, result)
        if watched and enabled.get("scalper"):
            state = await self._scalps_round(now, state, market, result)
        state = await self._hedge(state, market, done, watched and bool(enabled.get("hedge")), result)

        # 6. The books: a failure here must not undo or repeat what was decided above.
        await self._record(now, state, news, result)
        return result

    @staticmethod
    def _minute_missing(pair: str, market: _Market, now: datetime) -> bool:
        candles = market.candles.get(pair)
        return not candles or now.timestamp() - (candles[-1].ts + 60) >= MINUTE_MISSING

    # --- market data ------------------------------------------------------------------------------

    async def _fetch(self, now: datetime, result: TickResult) -> _Market:
        market = _Market()
        for pair in self._pairs:
            problem = None
            try:
                candles = await self._feed.ohlc(pair)
                if not candles:
                    raise FeedError("no candles")
                market.candles[pair] = self._candles[pair] = candles
                age = now - datetime.fromtimestamp(candles[-1].ts + 60, UTC)
                if age > STALE_AFTER:
                    problem = f"laatste candle is {int(age.total_seconds() // 60)} minuten oud"
            except FeedError as exc:
                problem = str(exc)
            try:
                market.quotes[pair] = self._quotes[pair] = await self._feed.quote(pair)
                self._quoted_at[pair] = now
            except FeedError as exc:
                problem = problem or str(exc)

            if problem is None:
                self._outage.discard(pair)
                continue
            market.stale.add(pair)
            result.skipped.append(f"{pair}: geen nieuwe posities, {problem}")
            if pair not in self._outage:  # once per outage, not every minute
                self._outage.add(pair)
                await self._laravel.post_event("risk", "trading.feed_error",
                                               f"Koersdata {pair} hapert: {problem}. Geen nieuwe posities op dit paar; stops blijven actief.",
                                               {"pair": pair, "error": problem[:300]})
        return market

    async def _fetch_quotes(self, pairs: list[str]) -> dict[str, Quote]:
        """Fresh prices after a news round, which can take seconds. A failure keeps this tick's earlier quote."""
        out = {}
        for pair in pairs:
            try:
                out[pair] = self._quotes[pair] = await self._feed.quote(pair)
            except FeedError as exc:
                log.warning("no fresh quote for %s: %s", pair, exc)
        return out

    async def _poll_news(self, now: datetime, result: TickResult) -> bool:
        if not self._news.feeds or (self._news_polled_at is not None and now - self._news_polled_at < self._news_interval):
            return False
        self._news_polled_at = now
        read = await self._news.poll(now)
        if read == 0:
            result.skipped.append("geen enkele nieuwsfeed is leesbaar; alleen de koersuitslag van BTC telt")
            if not self._news_down:
                log.warning("no news feed can be read; only the BTC range spike decides loud or quiet now")
        self._news_down = read == 0
        return True

    # --- ledger state -----------------------------------------------------------------------------

    async def _load(self, enabled: dict[str, bool], market: _Market, before: DeskState | None = None) -> DeskState:
        body = await self._laravel.trading_state()
        account = body["account"]
        if before is None:  # the state this tick started from
            self._reset_at = account.get("reset_at")
        positions = [self._position(raw) for raw in body["positions_open"]]
        await self._learn(positions)
        marks = {pair: q.mid for pair, q in self._quotes.items()}
        for pair, candles in self._candles.items():
            marks.setdefault(pair, candles[-1].close)
        cash = float(account["cash"])
        return DeskState(
            equity=cash + sum(p.unrealised(marks.get(p.pair, p.entry_price)) for p in positions),
            cash=cash,
            day_start_equity=float(account["day_start_equity"]),
            positions=positions,
            news_loud=before.news_loud if before else False,
            halted=bool(account["halted"]) or bool(before and before.halted),
            enabled=enabled,
            marks=marks,
            last_candle_ts={pair: c[-1].ts for pair, c in market.candles.items()},
        )

    @staticmethod
    def _position(raw: dict) -> Position:
        target = raw.get("target_price")
        return Position(
            id=int(raw["id"]), pair=raw["pair"], side=raw["side"], agent=raw["agent"], size=float(raw["size"]),
            entry_price=float(raw["entry_price"]), stop_price=float(raw["stop_price"]),
            target_price=None if target is None else float(target), fees=float(raw["fees"]),
            opened_at=datetime.fromisoformat(raw["opened_at"]),
        )

    async def _learn(self, positions: list[Position]) -> None:
        """Fill in the original stop (for R) and from when each position's stop must be checked."""
        ids = {p.id for p in positions}
        for memory in (self._initial_stop, self._checked_from):
            for gone in memory.keys() - ids:
                del memory[gone]
        new = [p for p in positions if p.id not in self._initial_stop]
        # Only a position from before a restart can already have its stop at the entry price.
        moved = [p for p in new if p.stop_price == p.entry_price]
        history = await self._laravel.stop_history(min(p.opened_at for p in moved)) if moved else {}
        for p in new:
            known = history.get(p.id, {}) if p in moved else {"initial_stop": p.stop_price}
            self._initial_stop[p.id] = known.get("initial_stop")
            self._checked_from.setdefault(p.id, (known.get("moved_at") or p.opened_at).timestamp())
        for p in positions:
            p.initial_stop = self._initial_stop[p.id]

    # --- Risk and Exit ----------------------------------------------------------------------------

    async def _stops(self, state: DeskState, market: _Market, result: TickResult) -> tuple[list[Close], set[int]]:
        """The stops that were hit, and the positions whose missed candles could not be fetched."""
        out: list[Close] = []
        unverified: set[int] = set()
        for p in state.positions:
            alone = replace(state, positions=[p])
            try:
                unseen = await self._unseen(p, market)
            except FeedError as exc:
                unseen = []
                unverified.add(p.id)
                result.skipped.append(f"#{p.id} wacht op oudere candles: {exc}")
            hit: list[Close] = []
            for candle in unseen:
                hit = self.risk.stops(alone, {p.pair: candle})
                if hit:
                    break
            if not unseen:  # no new candle: the last known quote still protects the position
                hit = self.risk.stops(alone, {}, self._quotes)
            out += hit
        return out, unverified

    async def _unseen(self, p: Position, market: _Market) -> list[Candle]:
        """The candles this position's stop was not checked against yet, oldest first."""
        since = self._checked_from[p.id]
        candles = market.candles.get(p.pair, [])
        unseen = [c for c in candles if c.ts + 60 > since]
        if candles and since < candles[0].ts:  # away longer than the 12 hours of 1-minute history
            unseen = await self._wider(p.pair, since, candles[0].ts) + unseen
        return unseen

    async def _wider(self, pair: str, since: float, until: int) -> list[Candle]:
        minutes = next((m for m in WIDER if until - since <= m * 60 * MAX_ROWS), WIDER[-1])
        candles = await self._feed.ohlc(pair, minutes)
        return [c for c in candles if c.ts + minutes * 60 > since and c.ts < until]

    async def _move_stops(self, state: DeskState, market: _Market, closing: set[int], result: TickResult) -> DeskState:
        for p in state.positions:  # whatever survived the stop check has now seen these candles
            if p.pair in market.candles and p.id not in closing:
                self._checked_from[p.id] = max(self._checked_from[p.id], market.candles[p.pair][-1].ts + 60)
        moves = [m for m in self.risk.break_even(state) if m.position_id not in closing]
        for move in moves:
            try:
                await self._laravel.move_stop(move.position_id, move.new_stop, agent="risk", reason=move.reason)
                result.moved += 1
            except PositionConflict:
                log.info("position %s was already closed", move.position_id)
            except PositionRejected as exc:
                result.skipped.append(f"stop van #{move.position_id} geweigerd: {exc}")
        return await self._load(state.enabled, market, state) if moves else state

    async def _close(self, closes: list[Close], state: DeskState, market: _Market, done: set[int], result: TickResult) -> DeskState:
        by_id = {p.id: p for p in state.positions}
        wrote = False
        for close in closes:
            p = by_id.get(close.position_id)
            if p is None or p.id in done:
                continue
            price = close.at_stop if close.at_stop is not None else fill_price(p.side, "close", market.quotes[p.pair])
            wrote = True
            done.add(p.id)
            try:
                await self._laravel.close_position(p.id, price, fee(price * p.size, self._fee_rate), close.reason, agent=close.agent)
                result.closed += 1
            except PositionConflict:
                log.info("position %s was already closed", p.id)
            except PositionRejected as exc:
                log.error("closing position %s was rejected: %s", p.id, exc)
                result.skipped.append(f"sluiten van #{p.id} geweigerd: {exc}")
        return await self._load(state.enabled, market, state) if wrote else state

    # --- Entry, Scalper and Hedge -------------------------------------------------------------------

    async def _entries(self, now: datetime, state: DeskState, market: _Market, result: TickResult) -> DeskState:
        for pair in self._pairs:
            if not market.tradable(pair):
                continue
            fives = market.fives(pair)
            if not fives or self._entry_bar.get(pair) == fives[-1].ts:
                continue
            bar = self._entry_bar[pair] = fives[-1].ts  # each closed candle is judged once
            closed_at = datetime.fromtimestamp(bar + 300, UTC)
            if any(p.agent == Entry.AGENT and p.pair == pair and p.opened_at >= closed_at for p in state.positions):
                continue  # opened on this candle before a restart
            proposal = self.entry.propose(pair, fives, state.equity, market.quotes[pair])
            if proposal is not None:
                state, _ = await self._open(proposal, state, market, result)
        return state

    async def _scalps_round(self, now: datetime, state: DeskState, market: _Market, result: TickResult) -> DeskState:
        while self._scalps and now - self._scalps[0] >= timedelta(hours=1):
            self._scalps.popleft()
        for pair in self._pairs:
            if not market.tradable(pair) or self._scalp_bar.get(pair) == market.candles[pair][-1].ts:
                continue
            candles = market.candles[pair]
            self._scalp_bar[pair] = candles[-1].ts
            mine = [p for p in state.positions if p.agent == Scalper.AGENT]
            # After a restart the open scalps are the only trace of the last hour.
            last_hour = max(len(self._scalps), sum(1 for p in mine if now - p.opened_at < timedelta(hours=1)))
            proposal = self.scalper.propose(pair, candles, market.fives(pair), state.equity, market.quotes[pair],
                                            len(mine), last_hour, state.news_loud)
            if self.scalper.last_block_reason:
                result.skipped.append(f"scalper {pair}: {self.scalper.last_block_reason}")
            if self.scalper.last_block_reason == COST_NOTE:
                await self._note_costs(now, pair)
            if proposal is not None:
                state, opened = await self._open(proposal, state, market, result)
                if opened:
                    self._scalps.append(now)
        return state

    async def _note_costs(self, now: datetime, pair: str) -> None:
        if self._cost_note_at is not None and now - self._cost_note_at < timedelta(hours=1):
            return
        self._cost_note_at = now
        await self._laravel.post_event("scalper", "trading.scalper_blocked",
                                       f"Signaal op {pair} niet genomen: {COST_NOTE}.", {"pair": pair})

    async def _hedge(self, state: DeskState, market: _Market, done: set[int], may_open: bool, result: TickResult) -> DeskState:
        atr5 = {}
        for pair in self._pairs:
            if market.tradable(pair) and (fives := market.fives(pair)):
                atr5[pair] = atr(fives)[-1]
        decision = self.hedge.decide(state, atr5)
        if isinstance(decision, Close):  # also when Hedge is switched off: nobody else closes its position
            pair = next(p.pair for p in state.positions if p.id == decision.position_id)
            return await self._close([decision], state, market, done, result) if market.tradable(pair) else state
        if decision is not None and may_open and market.tradable(decision.pair):
            state, _ = await self._open(decision, state, market, result)
        return state

    async def _open(self, proposal: Proposal, state: DeskState, market: _Market, result: TickResult) -> tuple[DeskState, bool]:
        quote = market.quotes[proposal.pair]
        proposal = self.risk.cap_size(state, proposal, quote)
        allowed, why = self.risk.allows(state, proposal, quote)
        if not allowed:
            result.skipped.append(f"{proposal.agent} {proposal.pair}: Risk zegt nee, {why}")
            return state, False
        price = fill_price(proposal.side, "open", quote)
        opened = False
        try:
            id = await self._laravel.open_position(proposal, price, fee(price * proposal.size, self._fee_rate))
            opened = True
            result.opened += 1
            self._initial_stop[id] = proposal.stop
            self._checked_from[id] = market.candles[proposal.pair][-1].ts + 60  # judged from the next candle on
        except (PositionRejected, PositionConflict) as exc:
            result.skipped.append(f"{proposal.agent} {proposal.pair} geweigerd: {exc}")
        return await self._load(state.enabled, market, state), opened

    # --- the books ----------------------------------------------------------------------------------

    def _oldest_mark(self, marks: dict[str, float]) -> datetime:
        """The time of the oldest price in the snapshot, so an outage never shows an old price as current."""
        return min(self._quoted_at.get(pair) or datetime.fromtimestamp(self._candles[pair][-1].ts + 60, UTC) for pair in marks)

    async def _record(self, now: datetime, state: DeskState, news: dict, result: TickResult) -> None:
        bucket = int(now.timestamp()) // EQUITY_EVERY
        if bucket != self._equity_bucket:
            try:
                await self._laravel.record_equity(state.equity)
                self._equity_bucket = bucket
            except httpx.HTTPError as exc:
                log.warning("equity point not stored: %s", exc)
                result.skipped.append("equity niet opgeslagen")
        if not state.marks:
            return  # nothing known yet; Laravel falls back to the entry prices
        risk = {"daily_loss_used": self.risk.daily_loss_used(state), "exposure": self.risk.exposure(state)}
        try:
            await self._laravel.post_snapshot(state.marks, news, risk, marks_at=self._oldest_mark(state.marks))
        except httpx.HTTPError as exc:
            log.warning("snapshot not stored: %s", exc)
            result.skipped.append("snapshot niet opgeslagen")
