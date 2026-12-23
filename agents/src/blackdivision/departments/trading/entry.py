"""Entry: trend entries on 5-minute candles.

Long when EMA(20) crosses above EMA(50) on the last closed candle and RSI(14) is between 50 and 70;
short on the mirror image (cross below, RSI between 30 and 50; shorts are simulated). Stop 1.5xATR(14)
from the fill, size 1% of equity over the stop distance, target +2R (Exit closes there).
"""

import math

from .desk_state import Proposal
from .fills import fill_price
from .indicators import atr, ema, rsi
from .models import Candle, Quote


class Entry:
    AGENT = "entry"

    def __init__(self, fast: int = 20, slow: int = 50, rsi_period: int = 14, atr_period: int = 14,
                 stop_atr: float = 1.5, risk_per_trade: float = 0.01, target_r: float = 2.0) -> None:
        self.fast = fast
        self.slow = slow
        self.rsi_period = rsi_period
        self.atr_period = atr_period
        self.stop_atr = stop_atr
        self.risk_per_trade = risk_per_trade
        self.target_r = target_r

    def propose(self, pair: str, candles5: list[Candle], equity: float, quote: Quote) -> Proposal | None:
        if len(candles5) < self.slow + 1 or equity <= 0:
            return None
        closes = [c.close for c in candles5]
        f, s = ema(closes, self.fast), ema(closes, self.slow)
        strength = rsi(closes, self.rsi_period)[-1]
        a = atr(candles5, self.atr_period)[-1]
        if any(math.isnan(v) for v in (f[-2], s[-2], f[-1], s[-1], strength, a)) or a <= 0:
            return None
        if f[-2] <= s[-2] and f[-1] > s[-1] and 50 <= strength <= 70:
            side, word = "long", "boven"
        elif f[-2] >= s[-2] and f[-1] < s[-1] and 30 <= strength <= 50:
            side, word = "short", "onder"
        else:
            return None
        entry = fill_price(side, "open", quote)
        distance = self.stop_atr * a
        sign = 1 if side == "long" else -1
        return Proposal(
            agent=self.AGENT,
            pair=pair,
            side=side,
            size=self.risk_per_trade * equity / distance,
            stop=entry - sign * distance,
            target=entry + sign * self.target_r * distance,
            reason=f"EMA20 kruist {word} EMA50, RSI {round(strength)}, stop 1,5×ATR",
        )
