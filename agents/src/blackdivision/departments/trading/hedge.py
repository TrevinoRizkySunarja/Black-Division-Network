"""Hedge: watches the combined directional exposure of BTC and ETH (ETH counted at its correlation).

Hedging on the same pair would only pay the spread twice, so a hedge always goes on the other pair, in
the opposite direction. Above 30% net it opens a hedge sized to bring the net back to 15%, with a stop at
2xATR(14) on 5-minute candles (Risk triggers it). When the exposure it hedges (the non-hedge positions)
falls below 10%, or turned around so that the hedge adds to it, it closes its hedge.
"""

import math

from .desk_state import Close, DeskState, Proposal, net_exposure, nl, pair_weight
from .models import Position

PAIRS = ("BTC/EUR", "ETH/EUR")


class Hedge:
    AGENT = "hedge"

    def __init__(self, correlation: float = 0.8, trigger: float = 0.30, target: float = 0.15, release: float = 0.10,
                 stop_atr: float = 2.0) -> None:
        self.correlation = correlation
        self.trigger = trigger
        self.target = target
        self.release = release
        self.stop_atr = stop_atr

    def net_exposure(self, state: DeskState, include_hedges: bool = True) -> float:
        return net_exposure(state, self.correlation, include_hedges)

    def decide(self, state: DeskState, atr5: dict[str, float]) -> Proposal | Close | None:
        hedges = [p for p in state.positions if p.is_hedge]
        underlying = self.net_exposure(state, include_hedges=False)
        if hedges and abs(underlying) < self.release:
            return Close(hedges[0].id, self.AGENT, "netto blootstelling onder 10%, hedge niet meer nodig", at_stop=None)
        for h in hedges:
            if (h.side == "long") == (underlying > 0):
                return Close(h.id, self.AGENT, "blootstelling is omgeslagen, hedge werkt nu de verkeerde kant op", at_stop=None)
        net = self.net_exposure(state)
        if abs(net) <= self.trigger or state.equity <= 0:
            return None
        other = self._other_pair(state.positions, state, net)
        mark = state.marks.get(other)
        a = atr5.get(other)
        if not mark or a is None or math.isnan(a) or a <= 0:
            return None
        side = "short" if net > 0 else "long"
        notional = (abs(net) - self.target) * state.equity / pair_weight(other, self.correlation)
        sign = 1 if side == "long" else -1
        return Proposal(
            agent=self.AGENT,
            pair=other,
            side=side,
            size=notional / mark,
            stop=mark - sign * self.stop_atr * a,
            target=None,
            reason=f"netto blootstelling {nl(net * 100, 0)}% (boven 30%); hedge op {other} terug naar 15%",
            is_hedge=True,
        )

    def _other_pair(self, positions: list[Position], state: DeskState, net: float) -> str:
        """The pair that carries most of the net exposure is hedged on the other pair."""
        per_pair = {pair: 0.0 for pair in PAIRS}
        for p in positions:
            sign = 1.0 if p.side == "long" else -1.0
            per_pair[p.pair] = per_pair.get(p.pair, 0.0) + sign * pair_weight(p.pair, self.correlation) * p.size * state.mark(p)
        direction = 1.0 if net > 0 else -1.0
        carrier = max(per_pair, key=lambda pair: direction * per_pair[pair])
        return next(pair for pair in PAIRS if pair != carrier)
