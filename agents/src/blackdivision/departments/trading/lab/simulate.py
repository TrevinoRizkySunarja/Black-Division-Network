"""Plays a Plan over candles. A signal on closed candle i-1 fills at the open of candle i, never at the close that
gave the signal. Every fill pays the fee and half the spread. One position at a time, the whole account in it.
"""

import statistics
from dataclasses import dataclass

from ..models import Candle
from .strategies import Plan

FLOOR = 1e-9  # a short can lose more than the account; the account stops at (almost) zero


@dataclass(frozen=True)
class Costs:
    fee: float = 0.0025  # per side, on the notional
    spread: float = 0.0005  # the whole spread; a fill pays half


@dataclass(frozen=True)
class Trade:
    side: str  # "long" | "short"
    opened: int  # index of the candle it filled in
    in_ts: int
    in_price: float
    out_ts: int
    out_price: float
    net: float  # after fee and spread, as a fraction of the money in it
    closed: int = 0  # index of the candle it closed in
    reason: str = "rule"  # "rule" | "stop" | "target" | "end"


@dataclass(frozen=True)
class Segment:
    start: int  # first candle of the segment ...
    end: int  # ... up to, not including, this one
    plan: Plan


@dataclass(frozen=True)
class Outcome:
    trades: list[Trade]
    equity: list[float]  # after each candle, starting from 1 before the first


@dataclass
class _Open:
    sign: int
    index: int
    ts: int
    fill: float
    money: float
    plan: Plan  # a position is closed by the rule that opened it, also after a new window has started
    stop: float | None
    target: float | None


def simulate(candles: list[Candle], segments: list[Segment], costs: Costs, shorts: bool) -> Outcome:
    half, trades, equity = costs.spread / 2, [], []
    money, position, blocked = 1.0, None, 0

    def close(price: float, i: int, reason: str) -> None:
        nonlocal money, position, blocked
        p = position
        if reason == "stop" and p.plan.fresh:
            blocked = p.sign
        fill = price * (1 - p.sign * half)
        net = max((p.sign * (fill - p.fill) - costs.fee * (p.fill + fill)) / p.fill, -1.0)
        money = max(p.money * (1 + net), FLOOR)
        trades.append(Trade("long" if p.sign > 0 else "short", p.index, p.ts, p.fill, candles[i].ts, fill, net, i, reason))
        position = None

    for segment in segments:
        for i in range(max(segment.start, 1), segment.end):
            c, last = candles[i], i - 1  # everything decided here comes from candle `last`, which is closed
            if position and (position.plan.leave_long if position.sign > 0 else position.plan.leave_short)[last]:
                close(c.open, i, "rule")
            if position is None and money > FLOOR:
                sign = segment.plan.enter[last]
                blocked = blocked if sign == blocked else 0
                if sign == blocked:  # nothing, or still the signal that was just stopped out
                    pass
                elif sign > 0 or (sign < 0 and shorts):
                    stop, target = segment.plan.stop, segment.plan.target
                    position = _Open(sign, i, c.ts, c.open * (1 + sign * half), money, segment.plan,
                                     c.open - sign * stop[last] if stop else None, c.open + sign * target[last] if target else None)
            if position and position.stop is not None:
                p = position
                if (c.low <= p.stop) if p.sign > 0 else (c.high >= p.stop):  # both in one candle: the stop counts
                    close(min(p.stop, c.open) if p.sign > 0 else max(p.stop, c.open), i, "stop")
                elif p.target is not None and ((c.high >= p.target) if p.sign > 0 else (c.low <= p.target)):
                    close(p.target, i, "target")
            if position:
                p = position
                value = p.money * (1 + p.sign * (c.close - p.fill) / p.fill - costs.fee)
                if value <= FLOOR:  # the account is gone: no waiting until the price comes back
                    close(c.close, i, "end")
                equity.append(max(value, FLOOR))
            else:
                equity.append(money)
    if position:  # still open at the end: counted at the last price, with costs
        end = segments[-1].end - 1
        close(candles[end].close, end, "end")
        equity[-1] = money
    return Outcome(trades, equity)


def hold(candles: list[Candle], start: int, end: int, costs: Costs) -> list[float]:
    """Buy at the first open, sell at the last close, with the same costs: the benchmark."""
    fill = candles[start].open * (1 + costs.spread / 2)
    equity = [1 + (c.close - fill) / fill - costs.fee for c in candles[start:end]]
    out = candles[end - 1].close * (1 - costs.spread / 2)
    equity[-1] = 1 + (out - fill - costs.fee * (fill + out)) / fill
    return equity


def returns(equity: list[float]) -> list[float]:
    return [b / a - 1 for a, b in zip([1.0, *equity], equity)]


def sharpe(changes: list[float], per_year: float) -> float:
    if len(changes) < 2:
        return 0.0
    sd = statistics.pstdev(changes)
    return statistics.fmean(changes) / sd * per_year**0.5 if sd > 1e-15 else 0.0


def drawdown(equity: list[float]) -> float:
    peak, worst = 1.0, 0.0
    for value in equity:
        peak = max(peak, value)
        worst = max(worst, 1 - value / peak)
    return worst
