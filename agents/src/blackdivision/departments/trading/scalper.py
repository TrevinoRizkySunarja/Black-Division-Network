"""Scalper: mean reversion on 1-minute candles, only with the 5-minute trend and only when it pays.

Buys a close below the lower Bollinger band (20, 2) while the 5-minute EMA(50) slopes up (mirror for
short). Target: the middle band. Stop: 0.5xATR(14). Cost gate: the move to the target must be at least
3x the round-trip cost (2 x fee + spread). At most 3 open scalps and 6 new ones per hour, only while
the tape is quiet. At the default 0.25% fee it will rarely trade; `last_block_reason` says why.
"""

import math

from .desk_state import Proposal, nl
from .fills import fill_price
from .indicators import atr, bollinger, ema
from .models import Candle, Quote

COST_NOTE = "kosten te hoog voor scalpen"
WINDOW = 200  # enough 1-minute history for the bands and a settled ATR


class Scalper:
    AGENT = "scalper"

    def __init__(self, fee_rate: float, max_open: int = 3, max_per_hour: int = 6, cost_multiple: float = 3.0,
                 period: int = 20, k: float = 2.0, atr_period: int = 14, stop_atr: float = 0.5,
                 trend_period: int = 50, risk_per_trade: float = 0.01) -> None:
        self.fee_rate = fee_rate
        self.max_open = max_open
        self.max_per_hour = max_per_hour
        self.cost_multiple = cost_multiple
        self.period = period
        self.k = k
        self.atr_period = atr_period
        self.stop_atr = stop_atr
        self.trend_period = trend_period
        self.risk_per_trade = risk_per_trade
        self.last_block_reason: str | None = None

    def propose(self, pair: str, candles1: list[Candle], candles5: list[Candle], equity: float, quote: Quote,
                open_scalps: int, scalps_last_hour: int, news_loud: bool) -> Proposal | None:
        self.last_block_reason = None
        if news_loud:
            self.last_block_reason = "nieuws luid; scalper wacht"
            return None
        if open_scalps >= self.max_open:
            self.last_block_reason = f"al {open_scalps} scalps open (max {self.max_open})"
            return None
        if scalps_last_hour >= self.max_per_hour:
            self.last_block_reason = f"al {scalps_last_hour} scalps dit uur (max {self.max_per_hour})"
            return None
        window = candles1[-WINDOW:]
        if len(window) < max(self.period, self.atr_period) or equity <= 0:
            return None
        closes = [c.close for c in window]
        lower, middle, upper = bollinger(closes, self.period, self.k)[-1]
        a = atr(window, self.atr_period)[-1]
        trend = ema([c.close for c in candles5], self.trend_period)
        if len(trend) < 2 or any(math.isnan(v) for v in (lower, a, trend[-1], trend[-2])) or a <= 0:
            return None
        rising = trend[-1] > trend[-2]
        if closes[-1] < lower and rising:
            side, where = "long", "onder de onderste"
        elif closes[-1] > upper and not rising and trend[-1] < trend[-2]:
            side, where = "short", "boven de bovenste"
        else:
            return None
        entry = fill_price(side, "open", quote)
        move = (middle - entry) / entry if side == "long" else (entry - middle) / entry
        if move <= 0:
            return None
        if move < self.cost_multiple * (2 * self.fee_rate + quote.spread_rate):
            self.last_block_reason = COST_NOTE
            return None
        distance = self.stop_atr * a
        sign = 1 if side == "long" else -1
        return Proposal(
            agent=self.AGENT,
            pair=pair,
            side=side,
            size=self.risk_per_trade * equity / distance,
            stop=entry - sign * distance,
            target=middle,
            reason=f"slot {where} Bollinger-band, doel middenband {nl(middle)}, stop 0,5×ATR",
        )
