"""Kiezen: which rule, with which parameters, on one market. Only candles that were closed at that moment are used.

The lab's way: the best Sharpe after costs on 240 candles. A new rule must also have done better on the 60 candles after its
training, which it had not seen. `strict` asks for the lab's verdict too, measured on the same past candles.
"""

from dataclasses import dataclass, replace

from ..lab.data import kind
from ..lab.simulate import Costs, Segment, Trade, hold, simulate
from ..lab.strategies import STRATEGIES, Params, Plan, with_stop
from ..lab.walkforward import SECONDS, WINDOWS, evidence, score, walk
from ..models import Candle
from .words import pct, times

TRAIN, UNSEEN = WINDOWS["1d"]  # candles; the same on every timeframe the Pilot uses
WARM = 100  # candles before the training window, so that slow averages exist when it starts
PROOF = 600  # candles behind the verdict in strict mode


@dataclass(frozen=True)
class Choice:
    rule: str | None
    params: Params
    why: str


@dataclass(frozen=True)
class Ranked:
    enough: bool
    sharpe: float
    rule: str
    params: Params
    plan: Plan

    @property
    def usable(self) -> bool:
        return self.enough and self.sharpe > 0


@dataclass(frozen=True)
class Challenge:
    """Two rules on the same candles that neither had seen."""

    rule: str
    params: Params
    mine: float
    current: float
    trades: int


def plan_of(rule: str, params: Params, candles: list[Candle]) -> Plan:
    """The rule with a stop, always."""
    return with_stop(STRATEGIES[rule].plan(candles, params), candles)


def combinations(rules: tuple[str, ...], markets: list[tuple[str, str]]) -> int:
    return sum(len(STRATEGIES[r].sets(m, t)) for r in rules for m, t in markets)


def first_candle(end: int, unseen: int = 0) -> int:
    return max(0, end - unseen - TRAIN - WARM)


def ranking(candles: list[Candle], start: int, end: int, market: str, timeframe: str, rules: tuple[str, ...], costs: Costs, shorts: bool) -> list[Ranked]:
    """Per rule its best parameters on candles start..end-1, the best rule first. A tie goes to the first rule of the settings."""
    out = []
    for rule in rules:
        rows = []
        for params in STRATEGIES[rule].sets(market, timeframe):
            plan = plan_of(rule, params, candles)
            rows.append(Ranked(*score(candles, plan, start, end, costs, shorts), rule, params, plan))
        if rows:
            out.append(max(rows, key=lambda r: (r.enough, r.sharpe)))
    return sorted(out, key=lambda r: (not r.enough, -r.sharpe))


def verdict(candles: list[Candle], end: int, market: str, timeframe: str, rule: str, costs: Costs, shorts: bool, tried: int) -> tuple[str, str]:
    """The lab's test on the candles up to now: (verdict, why)."""
    part = candles[max(0, end - PROOF):end]
    if len(part) <= TRAIN + UNSEEN:
        return "none", "Er zijn te weinig candles voor een test."
    strategy = replace(STRATEGIES[rule], plan=lambda rows, params: plan_of(rule, params, rows))
    done = walk(part, strategy, TRAIN, UNSEEN, costs, shorts, strategy.sets(market, timeframe))
    found = evidence(done, hold(part, done.start, len(part), costs), SECONDS[timeframe], f"{rule}:{market}:{timeframe}:{part[-1].ts}", tried)
    return found.verdict, found.why


def choose(candles: list[Candle], end: int, market: str, timeframe: str, rules: tuple[str, ...], costs: Costs, shorts: bool, strict: bool,
           tried: int) -> Choice:
    """The best rule on the last 240 closed candles, or none."""
    shorts = shorts and kind(market) == "crypto"
    if end < TRAIN:
        return Choice(None, {}, f"Nog maar {end} candles; de Pilot wil er {TRAIN} om te oefenen.")
    part = candles[first_candle(end):end]
    rows = ranking(part, len(part) - TRAIN, len(part), market, timeframe, rules, costs, shorts)
    if not rows:
        return Choice(None, {}, "Geen van de gekozen regels werkt op deze candles.")
    usable = [r for r in rows if r.usable]
    if not usable:
        return Choice(None, {}, f"Geen regel hield op de laatste {TRAIN} candles iets over na kosten. Dan liever niets doen.")
    if not strict:
        best = usable[0]
        return Choice(best.rule, best.params, f"{STRATEGIES[best.rule].name} deed het op de laatste {TRAIN} candles het best na kosten. "
                                              "Dat is oefenen, geen bewijs.")
    for r in usable:
        found, why = verdict(candles, end, market, timeframe, r.rule, costs, shorts, tried)
        if found != "none":
            return Choice(r.rule, r.params, f"{STRATEGIES[r.rule].name} heeft {'zwak' if found == 'weak' else 'tot nu toe sterk'} bewijs op ongeziene candles. {why}")
    return Choice(None, {}, "Streng ingesteld: voor geen enkele regel is er bewijs, dus het geld blijft staan.")


def challenge(candles: list[Candle], end: int, market: str, timeframe: str, rules: tuple[str, ...], current: str | None, costs: Costs, shorts: bool,
              strict: bool, tried: int) -> Challenge | None:
    """A rule that beat the current one in training and also on the 60 candles after it. Both picked their parameters before
    those 60 candles."""
    shorts = shorts and kind(market) == "crypto"
    if end < TRAIN + UNSEEN:
        return None
    part = candles[first_candle(end, UNSEEN):end]
    split = len(part) - UNSEEN
    rows = ranking(part, split - TRAIN, split, market, timeframe, rules, costs, shorts)
    best = next((r for r in rows if r.usable), None)
    if best is None or best.rule == current:
        return None
    mine = _unseen(part, split, best.plan, costs, shorts)
    now = next((r for r in rows if r.rule == current), None)
    theirs = _net(_unseen(part, split, now.plan, costs, shorts)) if now else 0.0
    if not mine or _net(mine) <= max(theirs, 0.0):
        return None
    if strict and verdict(candles, end, market, timeframe, best.rule, costs, shorts, tried)[0] == "none":
        return None
    fresh = part[UNSEEN:]  # the parameters it will use, from the latest 240 candles
    tuned = ranking(fresh, len(fresh) - TRAIN, len(fresh), market, timeframe, (best.rule,), costs, shorts)[0]
    return Challenge(best.rule, tuned.params, _net(mine), theirs, len(mine))


def recovered(candles: list[Candle], end: int, market: str, timeframe: str, rules: tuple[str, ...], costs: Costs, shorts: bool, strict: bool,
              tried: int) -> Challenge | None:
    """For a paused market: does the best rule of before make something on the last 60 candles? Strict asks for evidence here too."""
    return challenge(candles, end, market, timeframe, rules, None, costs, shorts, strict, tried)


def _unseen(candles: list[Candle], split: int, plan: Plan, costs: Costs, shorts: bool) -> list[Trade]:
    return simulate(candles, [Segment(split, len(candles), plan)], costs, shorts).trades


def _net(trades: list[Trade]) -> float:
    total = 1.0
    for t in trades:
        total *= 1 + t.net
    return total - 1


def compared(c: Challenge, current: str | None) -> str:
    name = STRATEGIES[c.rule].name
    against = f"{STRATEGIES[current].name} {pct(c.current)}" if current else "niets doen 0%"
    return f"Op {UNSEEN} candles die beide niet kenden: {name} {pct(c.mine)} in {times(c.trades, 'trade')}, {against}."
