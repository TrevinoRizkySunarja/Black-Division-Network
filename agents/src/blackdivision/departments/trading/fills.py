"""How paper fills are priced. Never better than reality: the spread is paid, the fee is paid, and a stop
fills at the stop or at a worse gap open.
"""

from .models import Candle, Position, Quote


def fill_price(side: str, action: str, quote: Quote) -> float:
    """Buy at the ask (open long, close short); sell at the bid (open short, close long)."""
    if side not in ("long", "short") or action not in ("open", "close"):
        raise ValueError(f"unknown fill {side}/{action}")
    buying = (side == "long") == (action == "open")
    return quote.ask if buying else quote.bid


def fee(notional: float, rate: float) -> float:
    return abs(notional) * rate


def stop_fill(position: Position, candle: Candle) -> float | None:
    """The price a stop fills at in this candle, or None when the candle did not reach it."""
    stop = position.stop_price
    if position.side == "long":
        if candle.low > stop:
            return None
        return min(stop, candle.open)
    if candle.high < stop:
        return None
    return max(stop, candle.open)
