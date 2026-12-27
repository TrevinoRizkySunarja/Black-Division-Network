"""The Pilot's engine: step(state, settings, candles) -> state. Pure and repeatable; the state is plain JSON.

Per closed candle, in the order of time: fill what was decided before at this open, check stop and target, count the money, look back
when a day or week has ended, and decide for the next open. Every decision only knows candles that had closed. Markets with
other timeframes run side by side: a candle is handled at the moment it closes.

Two things make a restart or a missed day harmless: the work depends on the time of the candles and never on the clock of the
computer, and a moment is only handled when every market has its candle for it.
"""

import copy
from bisect import bisect_right
from collections.abc import Callable, Iterable

from ..lab.data import kind
from ..lab.simulate import Costs
from ..lab.strategies import STRATEGIES, Params, Plan
from ..lab.walkforward import SECONDS
from ..models import Candle
from . import changes, review
from .choose import UNSEEN, choose, combinations, first_candle, plan_of
from .settings import PilotSettings, slower
from .words import eur, local_day, pct, period, price, share

Series = dict[tuple[str, str], list[Candle]]  # (market, timeframe) -> closed candles, oldest first
SMALLEST = 10.0  # euro; a smaller position is not worth its costs
ROOM = 1.05  # a gap at the open may make a position this much larger than planned, never larger than the room
CURVE, TRADES, LOG, REVIEWS, NETS = 800, 200, 200, 60, 5000
STALE = 3  # candles; a market this far behind the others no longer holds them up


def new_state(settings: PilotSettings, began: int) -> dict:
    money = float(settings.budget)
    return {
        "v": 1, "start": money, "began": began, "clock": began, "balance": money, "peak": money, "deepest": 0.0, "steps": 0, "costs": 0.0,
        "day": local_day(began).isoformat(), "day_start": money, "day_stop": None, "halt": None, "count": 0, "serial": 0,
        "settings": settings.data(), "slots": {}, "positions": {}, "orders": {}, "trades": [], "nets": [],
        "bench": {"cash": {m: money / len(settings.markets) for m in settings.markets}, "units": {}, "price": {}},
        "curve": [[began, money, money]], "beat": 0, "every": 1, "reviews": [], "log": [], "pending": {}, "watch": [],
        "since": {"key": period(began, settings.review_every), "ts": began, "equity": money, "bench": money, "costs": 0.0, "count": 0},
    }


def needed(state: dict | None, settings: PilotSettings) -> list[tuple[str, str]]:
    """Which candles the next step wants: every market on its timeframe, one slower in case it slows down, and what is still open."""
    slots = state["slots"] if state else {}
    out = []
    for market in dict.fromkeys([*settings.markets, *(state["positions"] if state else {})]):
        slot = slots.get(market)
        same = slot and market in settings.markets and slot["base"] == settings.timeframe(market)
        here = slot["tf"] if same or (slot and market not in settings.markets) else settings.timeframe(market)
        out += [(market, here), *([(market, after)] if (after := slower(market, here)) else [])]
    return out


def step(state: dict, settings: PilotSettings, candles: Series, costs: Costs = Costs(), *, started: int | None = None,
         decisions: Iterable[dict] = (), chooser: Callable[[dict], "review.Answer"] | None = None) -> dict:
    """Handles every new moment. `started` is when a person last pressed start; before it only stops were guarded. `chooser` picks the
    changes and writes the review; without one the rules do."""
    run = Run(copy.deepcopy(state), settings, candles, costs, started, chooser)
    run.go(decisions)
    return run.s


class Run:
    def __init__(self, state: dict, settings: PilotSettings, candles: Series, costs: Costs, started: int | None, chooser) -> None:
        self.s, self.settings, self.candles, self.costs = state, settings, candles, costs
        self.started, self.chooser = started, chooser
        self._closes = {key: [c.ts + SECONDS[key[1]] for c in rows] for key, rows in candles.items()}
        self._plans: dict[tuple, tuple[int, Plan]] = {}

    # --- what the other parts ask -----------------------------------------------------------------

    def rows(self, market: str) -> list[Candle]:
        return self.candles.get((market, self.s["slots"][market]["tf"]), [])

    def closed(self, market: str, at: int) -> int:
        """How many candles of this market had closed at that moment."""
        return bisect_right(self._closes.get((market, self.s["slots"][market]["tf"]), []), at)

    def shorts(self, market: str) -> bool:
        return self.settings.shorts and kind(market) == "crypto"

    @property
    def strict(self) -> bool:
        return self.settings.evidence == "strict"

    def tried(self) -> int:
        here = [(m, self.s["slots"][m]["tf"]) for m in self.settings.markets]
        return max(1, combinations(self.settings.strategies, here) * (2 if self.settings.shorts else 1))

    def risk(self) -> float:
        """The setting, halved once or twice after losses. It can never be above the setting."""
        return self.settings.risk_per_trade / 2 ** self.s["steps"]

    def open_result(self, p: dict) -> float:
        mark = self.s["slots"][p["market"]]["price"] or p["entry"]
        return (1 if p["side"] == "long" else -1) * (mark - p["entry"]) * p["size"]

    def equity(self) -> float:
        return self.s["balance"] + sum(self.open_result(p) for p in self.s["positions"].values())

    def bench(self) -> float:
        b = self.s["bench"]
        return sum(b["cash"].values()) + sum(units * b["price"][m] for m, units in b["units"].items())

    def drawdown(self) -> float:
        return max(0.0, 1 - self.equity() / self.s["peak"])

    def note(self, at: int, market: str | None, what: str, text: str) -> None:
        self.s["log"] = [*self.s["log"], {"ts": at, "market": market, "kind": what, "text": text}][-LOG:]

    # --- the round --------------------------------------------------------------------------------

    def go(self, decisions: Iterable[dict]) -> None:
        s = self.s
        if s["settings"] != self.settings.data():
            self._new_settings()
        if s["halt"] is not None and self.started is not None and self.started > s["halt"]:
            s["halt"], s["peak"] = None, self.equity()
            self.note(max(s["clock"], self.started), None, "look", "Iemand heeft de Pilot weer aangezet. De daling telt vanaf nu opnieuw.")
        for market in self.settings.markets:
            if market not in s["slots"]:
                s["slots"][market] = _slot(self.settings.timeframe(market))
        for d in decisions:
            changes.decide(self, str(d["change_id"]), bool(d["accept"]))
        if s["halt"] is None:
            for market in self.settings.markets:
                if s["slots"][market]["bucket"] is None:
                    self._plan_ahead(market, s["clock"])
        while (moment := self._next()) is not None:
            self._moment(*moment)

    def _next(self) -> tuple[int, list[tuple[str, Candle]]] | None:
        """The next closing time that every market has reached, with the candles that close then."""
        s, waiting, seen = self.s, {}, []
        for market in dict.fromkeys([*self.settings.markets, *s["positions"]]):
            rows, slot = self.rows(market), s["slots"][market]
            if not rows:
                continue
            width = SECONDS[slot["tf"]]
            seen.append((rows[-1].ts + width, width))
            i = self.closed(market, s["clock"]) if slot["seen"] is None else bisect_right(rows, slot["seen"], key=lambda c: c.ts)
            if i < len(rows):
                waiting[market] = rows[i]
        if not waiting:
            return None
        latest = max(last for last, _ in seen)
        ready = min(last + width for last, width in seen if last + STALE * width >= latest)
        at = min(c.ts + SECONDS[s["slots"][m]["tf"]] for m, c in waiting.items())
        if at >= ready:
            return None
        return at, [(m, c) for m, c in waiting.items() if c.ts + SECONDS[s["slots"][m]["tf"]] == at]

    def _moment(self, at: int, group: list[tuple[str, Candle]]) -> None:
        s = self.s
        in_time, before = at > s["clock"], s["clock"]  # a market whose data was away comes in late: its candles count, the calendar stays
        off = self.started is not None and at <= self.started
        for market, candle in group:
            self._candle(market, candle, off)
        if in_time:
            s["clock"] = at
            self._count(at)
            if at - before >= SECONDS["1d"]:
                s["day_stop"] = None  # daily candles: the stop of the last one has held for its whole day
            if not off and s["halt"] is None:
                self._limits(at)
            today = local_day(at).isoformat()
            if today != s["day"]:  # a loss that only shows at this moment, as with every daily candle, holds for the day that starts now
                s["day"], s["day_start"], s["day_stop"] = today, self.equity(), at if s["day_stop"] == at else None
            key = period(at, self.settings.review_every)
            if key != s["since"]["key"]:
                if off or s["halt"] is not None:
                    self.new_period(at, key)
                else:
                    self._look_back(at, key)
        elif not off and s["halt"] is None:
            self._limits(s["clock"])  # what came in late can have cost more than a day may
        if off or s["halt"] is not None:
            return
        for market, candle in group:
            self._decide(market, at)

    # --- the money --------------------------------------------------------------------------------

    def _candle(self, market: str, c: Candle, off: bool) -> None:
        s, slot = self.s, self.s["slots"][market]
        order = s["orders"].get(market)
        if order and c.ts >= order["ts"]:
            del s["orders"][market]
            if order["close"] and market in s["positions"]:
                self._close(market, c.open, c.ts, order["close"], "close")
            if order["open"] and market not in s["positions"]:
                self._open(market, c, order, off)
        p = s["positions"].get(market)
        if p and c.ts >= p["opened_ts"]:  # a longer candle that began before the position says nothing about its stop
            up = p["side"] == "long"
            if (c.low <= p["stop"]) if up else (c.high >= p["stop"]):  # both in one candle: the stop counts
                gap = c.open < p["stop"] if up else c.open > p["stop"]
                if p["fresh"]:
                    slot["blocked"] = 1 if up else -1
                self._close(market, c.open if gap else p["stop"], c.ts, "stop geraakt, met een gat in de koers" if gap else "stop geraakt", "stop")
            elif p["target"] is not None and ((c.high >= p["target"]) if up else (c.low <= p["target"])):
                self._close(market, p["target"], c.ts, "doel gehaald", "close")
        slot["price"], slot["seen"] = c.close, c.ts
        b = s["bench"]
        if market in b["cash"] and c.ts >= s["began"]:
            fill = c.open * (1 + self.costs.spread / 2)
            b["units"][market] = b["units"].get(market, 0.0) + b["cash"].pop(market) / (fill * (1 + self.costs.fee))
        if market in b["units"]:
            b["price"][market] = c.close
        if s["halt"] is not None and market in s["positions"] and market not in s["orders"]:  # filled just before the halt
            s["orders"][market] = {"ts": s["halt"], "close": "gestopt op de grootste daling", "open": None}

    def _open(self, market: str, c: Candle, order: dict, off: bool) -> None:
        s, o, half = self.s, order["open"], self.costs.spread / 2
        late = c.ts - order["ts"] > 2 * SECONDS[s["slots"][market]["tf"]]
        blocked = any(s[stop] is not None and c.ts >= s[stop] for stop in ("halt", "day_stop"))
        if off or late or blocked or market not in self.settings.markets or o["rule"] not in self.settings.strategies:
            self.note(c.ts, market, "skip", "De geplande instap ging niet door.")
            return
        sign = o["sign"]
        entry, stop = c.open * (1 + sign * half), c.open - sign * o["distance"]
        if stop <= 0:
            return
        size = min(o["risk"] / self._loss_per_unit(sign, entry, stop), o["most"] / entry)
        if size * entry < SMALLEST:
            return
        paid = size * entry * self.costs.fee
        s["balance"] -= paid
        s["costs"] += paid + size * c.open * half
        target = c.open + sign * o["target"] if o["target"] is not None else None
        s["positions"][market] = {
            "market": market, "side": "long" if sign > 0 else "short", "rule": o["rule"], "params": o["params"], "fresh": o["fresh"], "opened_ts": c.ts,
            "entry": entry, "stop": stop, "target": target if target is None or target > 0 else None, "size": size, "paid": paid, "raw": c.open,
        }
        self.note(c.ts, market, "open", f"{'Gekocht' if sign > 0 else 'Short gegaan (gesimuleerd)'} op {price(entry)} voor {eur(size * entry)}, "
                                        f"stop op {price(stop)}. Regel: {STRATEGIES[o['rule']].name}.")

    def _loss_per_unit(self, sign: int, entry: float, stop: float) -> float:
        """What one unit loses when the stop is hit, with the fee and the spread: the risk per trade is after costs."""
        return sign * (entry - stop) + stop * self.costs.spread / 2 + self.costs.fee * (entry + stop)

    def _close(self, market: str, at_price: float, ts: int, reason: str, what: str) -> None:
        s, slot, p, half = self.s, self.s["slots"][market], self.s["positions"].pop(market), self.costs.spread / 2
        sign = 1 if p["side"] == "long" else -1
        fill = at_price * (1 - sign * half)
        paid = fill * p["size"] * self.costs.fee
        gross = sign * (fill - p["entry"]) * p["size"]
        pnl, put = gross - paid - p["paid"], p["entry"] * p["size"]
        costs = paid + p["paid"] + (at_price + p["raw"]) * half * p["size"]
        s["balance"] += gross - paid
        s["costs"] += paid + at_price * half * p["size"]
        s["count"] += 1
        slot["trades"] += 1
        slot["pnl"] += pnl
        slot["paid"] += costs
        slot["moved"] += abs(at_price - p["raw"]) * p["size"]
        slot["nets"] = [*slot["nets"], pnl / put][-NETS:]
        s["nets"] = [*s["nets"], [ts, pnl / put]][-NETS:]
        s["trades"] = [*s["trades"], {
            "market": market, "side": p["side"], "rule": p["rule"], "in_ts": p["opened_ts"], "in_price": p["entry"], "out_ts": ts, "out_price": fill,
            "size": p["size"], "costs": costs, "pnl": pnl, "net": pnl / put, "reason": reason}][-TRADES:]
        self.note(ts, market, what, f"Gesloten op {price(fill)}: {reason}. Resultaat {eur(pnl)} ({pct(pnl / put)}) na kosten.")

    def _count(self, at: int) -> None:
        s, equity = self.s, self.equity()
        s["peak"] = max(s["peak"], equity)
        s["deepest"] = max(s["deepest"], self.drawdown())
        s["beat"] += 1
        if s["beat"] % s["every"] == 0:
            s["curve"].append([at, round(equity, 2), round(self.bench(), 2)])
            if len(s["curve"]) > CURVE:
                s["curve"], s["every"] = s["curve"][::2], s["every"] * 2

    def _limits(self, at: int) -> None:
        s, equity = self.s, self.equity()
        if self.drawdown() >= self.settings.max_drawdown:
            s["halt"] = at
            for market in s["positions"]:
                s["orders"][market] = {"ts": at, "close": "gestopt op de grootste daling", "open": None}
            self.note(at, None, "halt", f"De daling is {share(self.drawdown())} en de grens is {share(self.settings.max_drawdown)}. "
                                        "Alles gaat dicht en de Pilot stopt tot iemand hem weer aanzet.")
            return
        lost = 1 - equity / s["day_start"]
        if s["day_stop"] is None and lost >= self.settings.daily_loss:
            s["day_stop"] = at
            self.note(at, None, "halt", f"Vandaag {share(lost)} verloren; de grens is {share(self.settings.daily_loss)}. Geen nieuwe posities tot morgen.")

    # --- kijken, kiezen, handelen -------------------------------------------------------------------

    def _plan_ahead(self, market: str, at: int) -> None:
        """Every 60 candles: the first rule, or new parameters for the rule that is there. Another rule only comes from a review."""
        s, slot = self.s, self.s["slots"][market]
        rows, end = self.rows(market), self.closed(market, at)
        if not rows:
            return
        slot["bucket"] = at // (UNSEEN * SECONDS[slot["tf"]])
        slot["anchor"] = rows[first_candle(end)].ts if end else None
        if slot["state"] == "paused":
            return
        rules = (slot["rule"],) if slot["rule"] in self.settings.strategies else self.settings.strategies
        found = choose(rows, end, market, slot["tf"], rules, self.costs, self.settings.shorts, self.strict, self.tried())
        before = (slot["state"], slot["rule"], slot["params"])
        if found.rule:
            slot.update(state="active", rule=found.rule, params=found.params, why=found.why)
        else:
            slot.update(state="cash", rule=slot["rule"] if len(rules) == 1 and slot["rule"] in rules else None, why=found.why)
            slot["params"] = slot["params"] if slot["rule"] else {}
        if (slot["state"], slot["rule"], slot["params"]) != before:
            self.note(at, market, "look", slot["why"])

    def plan(self, market: str, rule: str, params: Params) -> tuple[int, Plan]:
        """(index of its first candle, the plan). It starts at a fixed candle, so the averages do not depend on how much history came in."""
        slot, rows = self.s["slots"][market], self.rows(market)
        start = bisect_right(rows, (slot["anchor"] or 0) - 1, key=lambda c: c.ts)
        key = (market, slot["tf"], rule, tuple(sorted(params.items())), rows[start].ts)
        if key not in self._plans:
            self._plans[key] = start, plan_of(rule, params, rows[start:])
        return self._plans[key]

    def _decide(self, market: str, at: int) -> None:
        s, slot = self.s, self.s["slots"][market]
        p = s["positions"].get(market)
        if market not in self.settings.markets:
            if p:
                s["orders"][market] = {"ts": at, "close": "deze markt staat niet meer aan", "open": None}
            return
        if slot["bucket"] != at // (UNSEEN * SECONDS[slot["tf"]]):
            self._plan_ahead(market, at)
        if p and (waiting := s["orders"].get(market)) and waiting["close"]:
            return  # it is on its way out already
        last, leave = self.closed(market, at) - 1, None
        if p:
            start, plan = self.plan(market, p["rule"], p["params"])
            if (plan.leave_long if p["side"] == "long" else plan.leave_short)[last - start]:
                leave = "de regel zegt: eruit"
            elif p["side"] == "short" and not self.shorts(market):
                leave = "short staat uit"
        entry = self._entry(market, at, last, p if leave else None) if p is None or leave else None
        if leave or entry:
            s["orders"][market] = {"ts": at, "close": leave, "open": entry}

    def _entry(self, market: str, at: int, last: int, leaving: dict | None) -> dict | None:
        """What to open at the next open, with the most it may cost and lose; None when there is nothing to do."""
        s, slot = self.s, self.s["slots"][market]
        if slot["rule"] is None or slot["state"] != "active":
            return None
        start, plan = self.plan(market, slot["rule"], slot["params"])
        i = last - start
        sign = plan.enter[i]
        if sign != slot["blocked"]:
            slot["blocked"] = 0
        if sign == 0 or sign == slot["blocked"] or (sign < 0 and not self.shorts(market)):
            slot["told"] = None
            return None
        if s["day_stop"] is not None:
            return self._skip(market, at, "day", "Er is een signaal, maar het dagverlies is bereikt.")
        others = [p for m, p in s["positions"].items() if m != market]
        waiting = [o["open"] for m, o in s["orders"].items() if m != market and o["open"]]
        if len(others) + len(waiting) >= self.settings.max_positions:
            return self._skip(market, at, "full", f"Er is een signaal, maar er zijn al {len(others) + len(waiting)} posities.")
        equity, held = self.equity(), sum(o["most"] for o in waiting)
        used = held + sum(p["size"] * (s["slots"][p["market"]]["price"] or p["entry"]) for p in others)
        cash = s["balance"] + (self.open_result(leaving) if leaving else 0.0) - held - sum(p["size"] * p["entry"] for p in others)
        room = min(self.settings.max_exposure * equity - used, cash) / (1 + 3 * self.costs.fee)
        now, risk = slot["price"], equity * self.risk()
        stop = now - sign * plan.stop[i]
        if stop <= 0:
            return None
        want = risk / self._loss_per_unit(sign, now, stop) * now * ROOM
        most = min(room, want)
        if most < SMALLEST:
            return self._skip(market, at, "room", f"Er is een signaal, maar er is al {share(used / equity, 0)} van het geld in gebruik.")
        slot["told"] = None
        return {"sign": sign, "rule": slot["rule"], "params": slot["params"], "fresh": plan.fresh, "distance": plan.stop[i],
                "target": plan.target[i] if plan.target else None, "risk": risk, "most": most}

    def _skip(self, market: str, at: int, reason: str, text: str) -> None:
        """Said once, and again only after the signal has gone."""
        if self.s["slots"][market]["told"] != reason:
            self.s["slots"][market]["told"] = reason
            self.note(at, market, "skip", text)

    # --- terugkijken en bijsturen ---------------------------------------------------------------------

    def new_period(self, at: int, key: str) -> None:
        self.s["since"] = {"key": key, "ts": at, "equity": self.equity(), "bench": self.bench(), "costs": self.s["costs"], "count": self.s["count"]}

    def _look_back(self, at: int, key: str) -> None:
        s = self.s
        changes.update_effects(self)
        options = changes.options(self, at)
        brief = review.brief(self, at, options)
        answer = review.checked(self.chooser(brief), options) if self.chooser else None
        answer = answer or review.by_rules(brief)
        made = []
        for option in options:
            if option["id"] not in answer.choice:
                continue
            asked = self.settings.adjust == "ask"
            made.append(changes.public(option, "proposed" if asked else "applied"))
            if asked:
                s["pending"][option["id"]] = option
            else:
                changes.apply(self, option, at)
        changes.keep_for_later(self, options, answer.choice)
        self.add_review(at, answer.by, answer.summary, answer.good, answer.bad, brief["numbers"], made)
        for m in made:
            self.note(at, m["market"], "change", f"{'Voorstel' if m['status'] == 'proposed' else 'Aangepast'}: {m['reason']}")
        self.new_period(at, key)

    def add_review(self, at: int, by: str, summary: str, good: list[str], bad: list[str], numbers: dict, made: list[dict]) -> None:
        self.s["serial"] += 1
        self.s["reviews"] = [*self.s["reviews"], {"id": f"r{at}-{self.s['serial']}", "ts": at, "by": by, "summary": summary, "good": good, "bad": bad,
                                                  "numbers": numbers, "changes": made}][-REVIEWS:]
        self.note(at, None, "review", summary)

    def _new_settings(self) -> None:
        """Money and history stay. What no longer fits is closed at the next open; what is new starts fresh."""
        s, old, new, at = self.s, self.s["settings"], self.settings.data(), self.s["clock"]
        numbers = review.numbers(self)
        worth = self.bench()
        s["settings"] = new
        for market, slot in list(s["slots"].items()):
            base = self.settings.timeframe(market)
            if market not in new["markets"]:
                s["orders"].pop(market, None)
                if market not in s["positions"]:
                    del s["slots"][market]
                    continue
            elif slot["base"] != base:
                self.change_timeframe(market, base, at, "de stijl is veranderd")
                slot["base"] = base
            elif slot["rule"] not in new["strategies"] or old["evidence"] != new["evidence"] or old["shorts"] != new["shorts"]:
                slot["bucket"] = None
                if slot["rule"] is not None and slot["rule"] not in new["strategies"]:  # also when this market is silent and cannot choose yet
                    slot.update(state="paused" if slot["state"] == "paused" else "cash", rule=None, params={})
                    if slot["state"] == "cash":
                        slot["why"] = "De regel van deze markt staat niet meer aan; de Pilot kiest opnieuw."
            if market in s["positions"] and market not in s["orders"] and market not in new["markets"]:
                s["orders"][market] = {"ts": at, "close": "deze markt staat niet meer aan", "open": None}
        if old["markets"] != new["markets"]:  # holding is split again over the markets that are on now
            s["bench"] = {"cash": {m: worth / len(new["markets"]) for m in new["markets"]}, "units": {}, "price": {}}
        changes.drop_pending(self)
        names = review.settings_words(old, new)
        self.add_review(at, "rules", f"Instellingen veranderd: {names}. Het geld en de geschiedenis blijven.", [], [], numbers, [])
        self.new_period(at, period(at, self.settings.review_every))

    def change_timeframe(self, market: str, timeframe: str, at: int, why: str) -> None:
        s, slot = self.s, self.s["slots"][market]
        s["orders"].pop(market, None)
        if market in s["positions"]:
            if slot["seen"] is not None and slot["seen"] + SECONDS[slot["tf"]] >= at:
                self._close(market, slot["price"], at, why, "close")  # now, at the last price: the next longer candle can be a day away
            else:  # the market is silent, so there is no price to sell at yet
                s["orders"][market] = {"ts": at, "close": why, "open": None}
        paused = slot["state"] == "paused"
        slot.update(tf=timeframe, seen=None, bucket=None, anchor=None, checked=None, rule=None, params={}, blocked=0, told=None, nets=[], paid=0.0, moved=0.0,
                    state="paused" if paused else "cash", why=slot["why"] if paused else f"Nieuwe candles van {timeframe}; de Pilot kiest opnieuw.")


def _slot(timeframe: str) -> dict:
    """What the Pilot remembers of one market. `base` is the timeframe of the style, `tf` the one in use."""
    return {"base": timeframe, "tf": timeframe, "seen": None, "price": None, "bucket": None, "anchor": None, "checked": None, "rule": None, "params": {},
            "state": "cash", "why": "Er is nog geen regel gekozen.", "blocked": 0, "told": None, "paused_at": None,
            "trades": 0, "pnl": 0.0, "nets": [], "paid": 0.0, "moved": 0.0}
