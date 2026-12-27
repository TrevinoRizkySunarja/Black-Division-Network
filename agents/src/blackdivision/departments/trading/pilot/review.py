"""Terugkijken: the numbers of a day or a week, and what the rules layer writes and picks from them. Claude gets the same brief."""

from dataclasses import dataclass, field

from ..lab.strategies import STRATEGIES
from .changes import MOST
from .words import eur, pct, share, times

LABELS = {"budget": "startbedrag", "markets": "markten", "style": "stijl", "strategies": "regels", "shorts": "short", "risk_per_trade": "risico per trade",
          "max_exposure": "grootste inzet", "max_positions": "aantal posities", "daily_loss": "dagverlies", "max_drawdown": "grootste daling",
          "evidence": "bewijs", "adjust": "bijsturen", "review_every": "terugkijken"}
SHARES = ("risk_per_trade", "max_exposure", "daily_loss", "max_drawdown")


@dataclass(frozen=True)
class Answer:
    choice: list[str]
    summary: str
    good: list[str] = field(default_factory=list)
    bad: list[str] = field(default_factory=list)
    by: str = "rules"


def numbers(run) -> dict:
    since, s = run.s["since"], run.s
    return {"net": round(run.equity() / since["equity"] - 1, 6), "costs": round(max(s["costs"] - since["costs"], 0.0), 2),
            "benchmark": round(run.bench() / since["bench"] - 1, 6) if since["bench"] > 0 else 0.0, "trades": s["count"] - since["count"]}


def brief(run, at: int, options: list[dict]) -> dict:
    """Everything that may be used for the text, as numbers and in words."""
    s, count = run.s, run.s["count"] - run.s["since"]["count"]
    trades = s["trades"][-count:] if count else []  # the list holds the last 200, more than any day or week has had
    markets = []
    for market in run.settings.markets:
        slot, mine = s["slots"][market], [t for t in trades if t["market"] == market]
        markets.append({"market": market, "timeframe": slot["tf"], "rule": STRATEGIES[slot["rule"]].name if slot["rule"] else None, "state": slot["state"],
                        "why": slot["why"], "trades": len(mine), "pnl": sum(t["pnl"] for t in mine), "open": market in s["positions"]})
    ranked = sorted(trades, key=lambda t: t["pnl"])
    earlier = [c for r in s["reviews"][-5:] for c in r["changes"] if c["effect"]]
    return {"at": at, "every": run.settings.review_every, "adjust": run.settings.adjust, "evidence": run.settings.evidence, "numbers": numbers(run),
            "equity": run.equity(), "start": s["start"], "all_trades": s["count"], "all_costs": s["costs"], "bench": run.bench(),
            "drawdown": run.drawdown(), "max_drawdown": run.settings.max_drawdown, "risk": run.risk(), "risk_setting": run.settings.risk_per_trade,
            "day_stop": s["day_stop"] is not None, "markets": markets, "worst": ranked[0] if ranked else None, "best": ranked[-1] if ranked else None,
            "earlier": [{"kind": c["kind"], "market": c["market"], "reason": c["reason"], "effect": c["effect"]} for c in earlier[-3:]],
            "options": [{k: o[k] for k in ("id", "kind", "market", "before", "after", "reason")} for o in options]}


def _trade(t: dict) -> str:
    return f"{t['market']} met {STRATEGIES[t['rule']].name}: {eur(t['pnl'])} ({pct(t['net'])}), {t['reason']}"


def trade_words(b: dict) -> tuple[list[str], list[str]]:
    """(good, bad): the outer trades, called what they were."""
    best, worst, count = b["best"], b["worst"], b["numbers"]["trades"]
    if not count or best is None:
        return [], []
    if count == 1:
        return ([f"Eén trade, met winst: {_trade(best)}."], []) if best["pnl"] > 0 else ([], [f"Eén trade, met verlies: {_trade(best)}."])
    if best["pnl"] <= 0:
        return [], [f"Elke trade verloor. De kleinste: {_trade(best)}.", f"De grootste: {_trade(worst)}."]
    if worst["pnl"] >= 0:
        return [f"Elke trade won. De grootste: {_trade(best)}.", f"De kleinste: {_trade(worst)}."], []
    return [f"Beste trade: {_trade(best)}."], [f"Slechtste trade: {_trade(worst)}."]


def headline(b: dict) -> str:
    n, word = b["numbers"], "dag" if b["every"] == "day" else "week"
    result = f"een verlies van {share(-n['net'])}" if round(n["net"], 4) < 0 else f"{pct(n['net'])}" if round(n["net"], 4) else "geen winst en geen verlies"
    return f"Deze {word}: {result}. Vasthouden gaf {pct(n['benchmark'])}. {times(n['trades'], 'trade')}, {eur(n['costs'])} aan kosten."


def by_rules(b: dict) -> Answer:
    """The most careful changes first, at most two. Without a reason nothing changes, and that is said too."""
    choice = [o["id"] for o in b["options"][:MOST]]
    n = b["numbers"]
    good, bad = trade_words(b)
    if round(n["net"], 4) < round(n["benchmark"], 4):
        bad.append(f"Vasthouden deed het beter: {pct(n['benchmark'])} tegen {pct(n['net'])}.")
    elif round(n["net"], 4) > round(n["benchmark"], 4):
        good.append(f"Beter dan vasthouden: {pct(n['net'])} tegen {pct(n['benchmark'])}.")
    if b["day_stop"]:
        bad.append("Het dagverlies is bereikt.")
    if b["drawdown"] >= b["max_drawdown"] / 2:
        bad.append(f"De daling vanaf de top is {share(b['drawdown'])}; bij {share(b['max_drawdown'])} stopt de Pilot.")
    good += [f"Eerder aangepast: {e['effect']}" for e in b["earlier"][-1:]]
    resting = [m["market"] for m in b["markets"] if m["state"] != "active"]
    if resting:
        good.append(f"Niets doen op {', '.join(resting)}: daar is nu geen goede reden om te handelen.")
    if choice:
        ends = f"{times(len(choice), 'aanpassing').replace('aanpassings', 'aanpassingen')} {'voorgesteld' if b['adjust'] == 'ask' else 'gedaan'}."
    else:
        ends = "Niets veranderd: er is geen reden met genoeg cijfers erachter."
    return Answer(choice, f"{headline(b)} {ends}", good[:10], bad[:10])


def checked(answer: Answer | None, options: list[dict]) -> Answer | None:
    """Whoever answers can only pick from the list, at most two, and one per market. Anything else: the rules decide."""
    if answer is None:
        return None
    by_id = {o["id"]: o for o in options}
    if len(answer.choice) > MOST or len(set(answer.choice)) != len(answer.choice) or any(c not in by_id for c in answer.choice):
        return None
    where = [by_id[c]["market"] for c in answer.choice]
    return answer if len(set(where)) == len(where) else None


def settings_words(old: dict, new: dict) -> str:
    def word(key: str, value) -> str:
        if key in SHARES:
            return share(value)
        if isinstance(value, bool):
            return "aan" if value else "uit"
        return str(len(value)) if isinstance(value, list) else str(value)

    changed = [k for k in LABELS if old.get(k) != new.get(k)]
    return ", ".join(f"{LABELS[k]} van {word(k, old[k])} naar {word(k, new[k])}" if not isinstance(new[k], list) or len(old[k]) != len(new[k])
                     else f"andere {LABELS[k]}" for k in changed)
