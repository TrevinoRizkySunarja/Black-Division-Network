"""Exit: takes profit. Closes at +2R or at the position's own target, and earlier when momentum stalls:
at least +0.5R and the EMA(9) of the 5-minute closes turned against the position for 2 candles in a row.
Hedges are not Exit's business; Hedge closes them itself.
"""

import math

from .desk_state import Close, DeskState, nl
from .indicators import ema
from .models import Candle, Position


class Exit:
    AGENT = "exit"

    def __init__(self, stall_r: float = 0.5, target_r: float = 2.0, ema_period: int = 9, stall_bars: int = 2) -> None:
        self.stall_r = stall_r
        self.target_r = target_r
        self.ema_period = ema_period
        self.stall_bars = stall_bars

    def decide(self, state: DeskState, candles5: dict[str, list[Candle]]) -> list[Close]:
        out: list[Close] = []
        for p in state.positions:
            if p.is_hedge:
                continue
            mark = state.mark(p)
            r = p.r_multiple(mark)
            if r >= self.target_r:
                out.append(Close(p.id, self.AGENT, "doel +2R bereikt", at_stop=None))
            elif p.target_price is not None and self._reached(p, mark):
                out.append(Close(p.id, self.AGENT, f"doel {nl(p.target_price)} bereikt", at_stop=None))
            elif r >= self.stall_r and self._stalls(p, candles5.get(p.pair) or []):
                way = "omlaag" if p.side == "long" else "omhoog"
                out.append(Close(p.id, self.AGENT, f"momentum stalt bij +{nl(r, 1)}R (EMA9 twee candles {way})", at_stop=None))
        return out

    @staticmethod
    def _reached(p: Position, mark: float) -> bool:
        return mark >= p.target_price if p.side == "long" else mark <= p.target_price

    def _stalls(self, p: Position, candles: list[Candle]) -> bool:
        e = ema([c.close for c in candles], self.ema_period)
        tail = e[-(self.stall_bars + 1):]
        if len(tail) < self.stall_bars + 1 or any(math.isnan(v) for v in tail):
            return False
        steps = [b - a for a, b in zip(tail, tail[1:])]
        return all(s < 0 for s in steps) if p.side == "long" else all(s > 0 for s in steps)
