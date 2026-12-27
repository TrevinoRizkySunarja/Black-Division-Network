"""Bijsturen: which changes are allowed now, with the numbers that allow them, and how each one is carried out.

This list is all the freedom there is. A person, the rules or Claude may pick from it; nobody can add to it. No change can go past a
setting: the risk is the setting divided by 1, 2 or 4, and everything else only makes the Pilot do less or pick another rule.
"""

from ..lab.evidence import MIN_TRADES, block_bootstrap
from ..lab.strategies import STRATEGIES
from ..lab.walkforward import SECONDS, public as shown
from .choose import UNSEEN, challenge, compared, first_candle, recovered
from .settings import slower
from .words import eur, pct, share, times

MOST = 2  # changes per review
KINDS = ("lower_risk", "pause_market", "switch_rule", "fewer_trades", "resume_market", "raise_risk")  # the most careful first
HALVINGS = ((0.5, 1), (0.75, 2))  # (part of the allowed drawdown, how often the risk is halved from there)
ENOUGH_FOR_COSTS = 10  # trades before the costs say something
FOLLOWED = 10  # reviews in which the effect of a change is measured


def options(run, at: int) -> list[dict]:
    """Every change that is allowed at this review, the most careful first."""
    out = [o for make in (_lower_risk, _raise_risk) if (o := make(run, at))]
    for market in run.settings.markets:
        slot = run.s["slots"][market]
        if not run.rows(market):
            continue
        out += [o for make in (_pause, _switch, _fewer, _resume) if (o := make(run, market, slot, at))]
    asked = {(p["kind"], p["market"]) for p in run.s["pending"].values()}  # still waiting for a person: not twice
    out = [o for o in out if (o["kind"], o["market"]) not in asked]
    return sorted(out, key=lambda o: KINDS.index(o["kind"]))


def _option(at: int, kind: str, market: str | None, before, after, reason: str, **do) -> dict:
    return {"id": f"c{at}-{kind}-{(market or 'alles').replace('/', '-')}", "kind": kind, "market": market, "before": before, "after": after,
            "reason": reason, "do": do}


def public(option: dict, status: str) -> dict:
    return {**{k: option[k] for k in ("id", "kind", "market", "before", "after", "reason")}, "status": status, "effect": None}


# --- the conditions -----------------------------------------------------------------------------

def _lower_risk(run, at: int) -> dict | None:
    down, limit, steps = run.drawdown(), run.settings.max_drawdown, run.s["steps"]
    wanted = max((n for part, n in HALVINGS if down >= part * limit), default=0)
    if wanted <= steps:
        return None
    before, after = run.risk(), run.settings.risk_per_trade / 2 ** (steps + 1)
    return _option(at, "lower_risk", None, before, after, f"De daling is {share(down)} en de grens is {share(limit)}. Het risico per trade gaat van "
                                                          f"{share(before, 3)} naar {share(after, 3)}.", steps=steps + 1)


def _raise_risk(run, at: int) -> dict | None:
    s, down = run.s, run.drawdown()
    net, traded = run.equity() / s["since"]["equity"] - 1, s["count"] - s["since"]["count"]
    if s["steps"] == 0 or net < 0 or traded == 0 or down >= HALVINGS[0][0] * run.settings.max_drawdown:
        return None
    before, after = run.risk(), run.settings.risk_per_trade / 2 ** (s["steps"] - 1)
    return _option(at, "raise_risk", None, before, after, f"Deze periode sloot zonder verlies ({pct(net)}) en de daling is terug op {share(down)}. Het risico per "
                                                          f"trade gaat van {share(before, 3)} naar {share(after, 3)}; de instelling is "
                                                          f"{share(run.settings.risk_per_trade, 3)}.", steps=s["steps"] - 1)


def _pause(run, market: str, slot: dict, at: int) -> dict | None:
    if slot["state"] == "paused" or len(slot["nets"]) < MIN_TRADES:
        return None
    margin = block_bootstrap(slot["nets"], f"{market}:{at}")
    if margin.high >= 0:
        return None
    return _option(at, "pause_market", market, slot["state"], "paused",
                   f"{times(len(slot['nets']), 'trade')} op {market}, en ook de bovenkant van de marge ligt onder nul: {pct(margin.low)} tot {pct(margin.high)} per trade.")


def _switch(run, market: str, slot: dict, at: int) -> dict | None:
    bucket = at // (UNSEEN * SECONDS[slot["tf"]])
    if slot["state"] == "paused" or slot["rule"] is None or slot["checked"] == bucket:
        return None
    slot["checked"] = bucket  # once per 60 candles: looking more often is trying more often
    s = run.settings
    found = challenge(run.rows(market), run.closed(market, at), market, slot["tf"], s.strategies, slot["rule"], run.costs, s.shorts, run.strict, run.tried())
    if found is None:
        return None
    return _option(at, "switch_rule", market, {"rule": slot["rule"], "params": shown(slot["params"])}, {"rule": found.rule, "params": shown(found.params)},
                   compared(found, slot["rule"]), rule=found.rule, params=found.params)


def _fewer(run, market: str, slot: dict, at: int) -> dict | None:
    after = slower(market, slot["tf"])
    if after is None or slot["state"] == "paused" or len(slot["nets"]) < ENOUGH_FOR_COSTS or slot["paid"] <= slot["moved"] / 2:
        return None
    if all(not STRATEGIES[r].sets(market, after) for r in run.settings.strategies):
        return None
    return _option(at, "fewer_trades", market, slot["tf"], after,
                   f"{times(len(slot['nets']), 'trade')} op {market} kostten {eur(slot['paid'])}, meer dan de helft van alle bewegingen samen "
                   f"({eur(slot['moved'])}). Langere candles geven minder trades.", timeframe=after)


def _resume(run, market: str, slot: dict, at: int) -> dict | None:
    if slot["state"] != "paused" or slot["paused_at"] is None or at - slot["paused_at"] < UNSEEN * SECONDS[slot["tf"]]:
        return None
    s = run.settings
    found = recovered(run.rows(market), run.closed(market, at), market, slot["tf"], s.strategies, run.costs, s.shorts, run.strict, run.tried())
    if found is None:
        return None
    return _option(at, "resume_market", market, "paused", {"rule": found.rule, "params": shown(found.params)}, compared(found, None),
                   rule=found.rule, params=found.params)


# --- carrying them out ----------------------------------------------------------------------------

def apply(run, option: dict, at: int) -> None:
    s, do, kind = run.s, option["do"], option["kind"]
    if kind in ("lower_risk", "raise_risk"):
        s["steps"] = do["steps"]
        s["watch"].append({"id": option["id"], "market": None, "equity": run.equity(), "bench": run.bench(), "left": FOLLOWED})
        return
    slot = s["slots"][option["market"]]
    if kind == "pause_market":
        slot.update(state="paused", paused_at=at, why=option["reason"])
        order = s["orders"].get(option["market"])
        if order and order["open"]:
            order["open"] = None
    elif kind == "fewer_trades":
        run.change_timeframe(option["market"], do["timeframe"], at, "de Pilot gaat naar langere candles")
    else:  # switch_rule and resume_market; an open position stays with the rule that opened it
        end = run.closed(option["market"], at)
        slot.update(state="active", rule=do["rule"], params=do["params"], why=option["reason"], nets=[], paused_at=None, blocked=0, told=None,
                    anchor=run.rows(option["market"])[first_candle(end)].ts, bucket=at // (UNSEEN * SECONDS[slot["tf"]]))
    s["watch"].append({"id": option["id"], "market": option["market"], "pnl": slot["pnl"], "trades": slot["trades"], "left": FOLLOWED})


def keep_for_later(run, all_options: list[dict], picked: list[str]) -> None:
    """A better rule that was not picked may be looked at again next time."""
    for o in all_options:
        if o["kind"] == "switch_rule" and o["id"] not in picked:
            run.s["slots"][o["market"]]["checked"] = None


def _find(run, change_id: str) -> dict | None:
    return next((c for r in run.s["reviews"] for c in r["changes"] if c["id"] == change_id), None)


def possible(run, option: dict) -> bool:
    """Is a proposal still within the settings and the state of now?"""
    kind, do, market = option["kind"], option["do"], option["market"]
    if kind == "lower_risk":
        return run.s["steps"] < do["steps"]
    if kind == "raise_risk":
        return run.s["steps"] > do["steps"] and run.drawdown() < HALVINGS[0][0] * run.settings.max_drawdown
    if market not in run.settings.markets or not run.rows(market):
        return False
    slot = run.s["slots"][market]
    if kind == "pause_market":
        return slot["state"] != "paused"
    if kind == "fewer_trades":
        return slower(market, slot["tf"]) == do["timeframe"]
    return do["rule"] in run.settings.strategies and (slot["state"] == "paused") == (kind == "resume_market") and bool(
        STRATEGIES[do["rule"]].sets(market, slot["tf"]))


def decide(run, change_id: str, accept: bool) -> None:
    """What a person said about a proposal. A second time, or for something unknown, nothing happens."""
    option = run.s["pending"].pop(change_id, None)
    if option is None:
        return
    change, at = _find(run, change_id), run.s["clock"]
    can = accept and possible(run, option)
    if can:
        apply(run, option, at)
    if change:
        change["status"] = "accepted" if can else "rejected"
        if accept and not can:
            change["effect"] = "Niet meer doorgevoerd: de instellingen of de markt zijn intussen veranderd."
    run.note(at, option["market"], "change", f"{'Aangenomen' if can else 'Niet doorgevoerd'}: {option['reason']}")


def drop_pending(run) -> None:
    """New settings: proposals made under the old ones are off the table."""
    for change_id in list(run.s["pending"]):
        option = run.s["pending"].pop(change_id)
        change = _find(run, change_id)
        if change:
            change["status"], change["effect"] = "rejected", "Vervallen: de instellingen zijn veranderd."
        if option["kind"] == "switch_rule" and option["market"] in run.s["slots"]:
            run.s["slots"][option["market"]]["checked"] = None


def update_effects(run) -> None:
    """What earlier changes did so far, written next to them for the next ten reviews."""
    s, keep = run.s, []
    for w in s["watch"]:
        change = _find(run, w["id"])
        slot = s["slots"].get(w["market"]) if w["market"] else None
        if change is None or (w["market"] and slot is None):
            continue
        if w["market"]:
            count, pnl = slot["trades"] - w["trades"], slot["pnl"] - w["pnl"]
            change["effect"] = f"Sindsdien {times(count, 'trade')} op {w['market']}" + (f", samen {eur(pnl)}." if count else ".")
        else:
            change["effect"] = f"Sindsdien {pct(run.equity() / w['equity'] - 1)}, vasthouden {pct(run.bench() / w['bench'] - 1)}."
        w["left"] -= 1
        if w["left"] > 0:
            keep.append(w)
    s["watch"] = keep
