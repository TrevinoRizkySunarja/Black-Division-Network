"""Risk: acts first every tick and has a veto over every other agent.

- Closes positions whose stop was touched (candle low for a long, high for a short; the quote when no
  new candle came in). The fill is the stop, or the worse gap open: never better.
- Moves the stop to the entry price once a position is +1R (not for hedges).
- Before any entry: at most 1% of equity at risk, at most 50% gross notional, at most 2 open positions
  per pair per agent, no entries after a 3% daily loss (Europe/Amsterdam day), none while News is loud.
- Hedges are checked differently: they must lower the net exposure and keep gross notional <= 100%.
"""

from dataclasses import replace

from .desk_state import Close, DeskState, Proposal, StopMove, gross_notional, net_exposure, pair_weight
from .fills import fill_price, stop_fill
from .models import Candle, Quote

EPS = 1e-9


class Risk:
    AGENT = "risk"

    def __init__(
        self,
        risk_per_trade: float = 0.01,
        max_exposure: float = 0.50,
        max_per_pair_agent: int = 2,
        daily_loss: float = 0.03,
        correlation: float = 0.8,
        max_gross_with_hedge: float = 1.00,
        min_notional: float = 10.0,
    ) -> None:
        self.risk_per_trade = risk_per_trade
        self.max_exposure = max_exposure
        self.max_per_pair_agent = max_per_pair_agent
        self.daily_loss = daily_loss
        self.correlation = correlation
        self.max_gross_with_hedge = max_gross_with_hedge
        self.min_notional = min_notional

    # --- protection: runs for every open position, whoever opened it ----------------------------

    def stops(self, state: DeskState, candles: dict[str, Candle], quotes: dict[str, Quote] | None = None) -> list[Close]:
        out: list[Close] = []
        for p in state.positions:
            candle = candles.get(p.pair)
            if candle is not None:
                fill = stop_fill(p, candle)
                if fill is None:
                    continue
                reason = "stop geraakt" if fill == p.stop_price else "stop geraakt (gat)"
            elif quotes and p.pair in quotes:
                price = fill_price(p.side, "close", quotes[p.pair])
                touched = price <= p.stop_price if p.side == "long" else price >= p.stop_price
                if not touched:
                    continue
                fill, reason = price, "stop geraakt (laatste koers)"
            else:
                continue
            out.append(Close(p.id, self.AGENT, reason, at_stop=fill))
        return out

    def break_even(self, state: DeskState) -> list[StopMove]:
        out: list[StopMove] = []
        for p in state.positions:
            if p.is_hedge or p.risk_per_unit <= 0:
                continue
            at_entry = p.stop_price >= p.entry_price if p.side == "long" else p.stop_price <= p.entry_price
            if not at_entry and p.r_multiple(state.mark(p)) >= 1.0 - EPS:
                out.append(StopMove(p.id, p.entry_price, "stop naar instap na +1R"))
        return out

    # --- the numbers ------------------------------------------------------------------------------

    @staticmethod
    def daily_loss_used(state: DeskState) -> float:
        if state.day_start_equity <= 0:
            return 0.0
        return max(0.0, (state.day_start_equity - state.equity) / state.day_start_equity)

    def must_halt(self, state: DeskState) -> bool:
        return self.daily_loss_used(state) >= self.daily_loss - EPS

    @staticmethod
    def exposure(state: DeskState) -> float:
        if state.equity <= 0:
            return float("inf")
        return gross_notional(state) / state.equity

    def size_for(self, equity: float, entry: float, stop: float) -> float:
        return equity * self.risk_per_trade / abs(entry - stop)

    # --- the veto ---------------------------------------------------------------------------------

    def allows(self, state: DeskState, p: Proposal, quote: Quote) -> tuple[bool, str]:
        if state.halted:
            return False, "dag gestopt na 3% verlies; geen nieuwe posities"
        if self.must_halt(state):
            return False, "dagverlies van 3% bereikt; geen nieuwe posities"
        if state.news_loud:
            return False, "nieuws luid; geen nieuwe posities"
        if state.equity <= 0 or p.size <= 0:
            return False, "grootte of vermogen niet positief"
        entry = fill_price(p.side, "open", quote)
        if (p.side == "long" and p.stop >= entry) or (p.side == "short" and p.stop <= entry):
            return False, "stop aan de verkeerde kant van de instap"
        same = sum(1 for o in state.positions if o.pair == p.pair and o.agent == p.agent)
        if same >= self.max_per_pair_agent:
            return False, f"al {same} posities van {p.agent} op {p.pair} (max {self.max_per_pair_agent})"
        notional = p.size * entry
        gross_after = gross_notional(state) + notional
        if p.is_hedge:
            before = net_exposure(state, self.correlation)
            sign = 1.0 if p.side == "long" else -1.0
            after = before + sign * pair_weight(p.pair, self.correlation) * notional / state.equity
            if abs(after) >= abs(before):
                return False, "hedge verlaagt de netto blootstelling niet"
            if gross_after > state.equity * self.max_gross_with_hedge * (1 + EPS):
                return False, "hedge zou de bruto blootstelling boven 100% brengen"
            return True, ""
        if p.size * abs(entry - p.stop) > state.equity * self.risk_per_trade * (1 + EPS):
            return False, "risico boven 1% van het vermogen"
        if gross_after > state.equity * self.max_exposure * (1 + EPS):
            return False, "blootstelling zou boven 50% van het vermogen komen"
        return True, ""

    def cap_size(self, state: DeskState, p: Proposal, quote: Quote) -> Proposal:
        """Trim a non-hedge entry to the room left under the 50% cap. Risk then stays below 1%.

        Without this, 1%-of-equity sizing on a tight 1.5xATR stop would ask for several times the
        equity in notional, and Risk would veto every entry.
        """
        if p.is_hedge:
            return p
        entry = fill_price(p.side, "open", quote)
        room = state.equity * self.max_exposure - gross_notional(state)
        if p.size * entry <= room or room < self.min_notional:
            return p  # fits, or no room worth trading: allows() decides
        return replace(p, size=room / entry, reason=f"{p.reason} (ingekort tot 50%-plafond)")
