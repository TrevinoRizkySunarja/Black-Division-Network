"""The report of a state: what Laravel stores and the portal and the site show. Whole amounts in euro, rounded to cents."""

from datetime import UTC, datetime
from statistics import fmean

from ..backtest import DISCLAIMER
from ..lab.evidence import Half, block_bootstrap, judge
from ..lab.simulate import returns, sharpe
from ..lab.strategies import STRATEGIES
from ..lab.walkforward import public
from .choose import combinations
from .settings import PilotSettings
from .words import eur, price, share

NOTE = "Aandelen-tokens volgen een aandeel of fonds en zijn geen aandeel; het verschil tussen euro en dollar telt nergens mee"
POINTS = 400


def _cents(value: float) -> float:
    return round(value, 2) or 0.0


def _exact(value: float | None) -> float | None:
    return None if value is None else round(value, 8)


def _thin(rows: list, most: int) -> list:
    if len(rows) <= most:
        return rows
    step = (len(rows) - 1) / (most - 1)
    return [rows[round(i * step)] for i in range(most)]


def report(state: dict, settings: PilotSettings) -> dict:
    s, slots = state, state["slots"]
    positions, value_sum, gross = [], 0.0, 0.0
    for p in s["positions"].values():
        mark = slots[p["market"]]["price"] or p["entry"]
        pnl = _cents((1 if p["side"] == "long" else -1) * (mark - p["entry"]) * p["size"])
        value = _cents(p["entry"] * p["size"] + pnl)
        value_sum += value
        gross += mark * p["size"]
        positions.append({"market": p["market"], "side": p["side"], "rule": p["rule"], "opened_ts": p["opened_ts"], "entry": _exact(p["entry"]),
                          "stop": _exact(p["stop"]), "target": _exact(p["target"]), "size": _exact(p["size"]), "value": value, "pnl": pnl})
    exact = s["balance"] + sum((1 if p["side"] == "long" else -1) * ((slots[p["market"]]["price"] or p["entry"]) - p["entry"]) * p["size"]
                               for p in s["positions"].values())
    equity = _cents(max(exact, 0.0))
    bench = sum(s["bench"]["cash"].values()) + sum(u * s["bench"]["price"][m] for m, u in s["bench"]["units"].items())

    curve = s["curve"] if s["curve"][-1][0] == s["clock"] else [*s["curve"], [s["clock"], equity, _cents(bench)]]
    nets = [n for _, n in s["nets"]]
    interval = block_bootstrap(nets, f"pilot:{len(nets)}:{s['clock']}") if len(nets) > 1 else None
    verdict, why = _verdict(s, settings, curve, nets, interval)
    drawdown = max(0.0, 1 - exact / s["peak"])
    status = "stopped" if s["halt"] is not None else "day_stop" if s["day_stop"] is not None else "trading" if positions or s["orders"] else "waiting"
    risk = settings.risk_per_trade / 2 ** s["steps"]
    return {
        "disclaimer": f"{DISCLAIMER}. {NOTE}." if any(m.endswith("x/USD") for m in settings.markets) else DISCLAIMER,
        "from": datetime.fromtimestamp(s["began"], UTC).date().isoformat(), "to": datetime.fromtimestamp(s["clock"], UTC).date().isoformat(), "currency": "EUR",
        "settings": settings.data(), "start": _cents(s["start"]), "equity": equity, "cash": _cents(equity - value_sum),
        "net_return": round(equity / s["start"] - 1, 6), "benchmark_return": round(bench / s["start"] - 1, 6),
        "benchmark": "Gelijk verdeeld kopen en vasthouden", "max_drawdown": round(min(s["deepest"], 1.0), 6), "costs": _cents(s["costs"]),
        "trades_count": s["count"], "win_rate": round(sum(n > 0 for n in nets) / len(nets), 4) if nets else None,
        "mean_trade": round(fmean(nets), 6) if nets else None, "interval": [round(interval.low, 6), round(interval.high, 6)] if interval else None,
        "verdict": verdict, "why": why, "status": status, "now": now(s, settings, status),
        "risk": {"per_trade": risk, "setting": settings.risk_per_trade, "exposure": round(gross / exact, 4) if exact > 0 else 0.0,
                 "day_loss": round(max(0.0, 1 - exact / s["day_start"]), 6), "drawdown": round(drawdown, 6)},
        "markets": [_market(m, slots[m], s) for m in settings.markets if m in slots],
        "positions": positions, "trades": [_trade(t) for t in s["trades"]], "equity_curve": [[t, a, b] for t, a, b in _thin(curve, POINTS)],
        "reviews": s["reviews"], "log": s["log"],
    }


def _market(market: str, slot: dict, s: dict) -> dict:
    return {"market": market, "timeframe": slot["tf"], "rule": slot["rule"], "rule_name": STRATEGIES[slot["rule"]].name if slot["rule"] else None,
            "params": public(slot["params"]), "state": slot["state"], "why": slot["why"], "price": _exact(slot["price"]), "trades": slot["trades"],
            "net": round(slot["pnl"] / s["start"], 6)}


def _trade(t: dict) -> dict:
    return {**t, "in_price": _exact(t["in_price"]), "out_price": _exact(t["out_price"]), "size": _exact(t["size"]), "costs": _cents(t["costs"]),
            "pnl": _cents(t["pnl"]), "net": round(t["net"], 6)}


def _verdict(s: dict, settings: PilotSettings, curve: list, nets: list[float], interval) -> tuple[str, str]:
    """The lab's own rules for evidence, on the Pilot as a whole."""
    if interval is None:
        return "none", f"{'Nog geen trades' if not nets else 'Nog maar 1 trade'}; daar valt niets over te zeggen."
    mine, theirs = (returns([row[i] / curve[0][i] for row in curve[1:]]) for i in (1, 2))
    middle, half = len(mine) // 2, curve[len(curve) // 2][0]
    halves = [Half(fmean(part) if part else 0.0, sharpe(mine[cut], 1.0), sharpe(theirs[cut], 1.0))
              for part, cut in (([n for t, n in s["nets"] if t < half], slice(0, middle)), ([n for t, n in s["nets"] if t >= half], slice(middle, None)))]
    tried = combinations(settings.strategies, [(m, s["slots"][m]["tf"]) for m in settings.markets if m in s["slots"]]) * (2 if settings.shorts else 1)
    return judge(len(nets), interval, max(tried, 1), sharpe(mine, 1.0), sharpe(theirs, 1.0), halves)


def now(s: dict, settings: PilotSettings, status: str) -> str:
    """One sentence: what it does and why."""
    if status == "stopped" and s["positions"]:
        return f"De daling kwam boven {share(settings.max_drawdown)}. Alles gaat dicht bij de volgende opening, en daarna stopt de Pilot."
    if status == "stopped":
        return f"De Pilot staat stil: de daling kwam boven {share(settings.max_drawdown)}. Alleen een mens zet hem weer aan."
    if status == "day_stop":
        return f"Vandaag is {share(settings.daily_loss)} of meer verloren. Er komen geen nieuwe posities tot morgen; de stops blijven staan."
    if s["positions"]:
        first = list(s["positions"].values())[-1]
        more = len(s["positions"]) - 1
        return (f"De Pilot houdt {first['market']} {'vast' if first['side'] == 'long' else 'short (gesimuleerd)'} volgens {STRATEGIES[first['rule']].name}, "
                f"met een stop op {price(first['stop'])}{f', en nog {more} andere' if more else ''}.")
    if s["orders"]:
        market, order = next(iter(s["orders"].items()))
        return f"De Pilot stapt in op {market} bij de volgende opening, voor hoogstens {eur(order['open']['most'])}." if order["open"] else "De Pilot stapt uit bij de volgende opening."
    active = [m for m in settings.markets if s["slots"].get(m, {}).get("state") == "active"]
    if active:
        slot = s["slots"][active[0]]
        return f"De Pilot wacht. Op {active[0]} geeft {STRATEGIES[slot['rule']].name} nu geen signaal."
    if settings.markets and all(s["slots"].get(m, {}).get("state") == "paused" for m in settings.markets):
        return "De Pilot houdt alles in kas: elke markt is gepauzeerd, omdat handelen daar verlies gaf."
    if settings.evidence == "strict":
        return "De Pilot houdt alles in kas: geen enkele regel heeft genoeg bewijs."
    return "De Pilot houdt alles in kas: geen enkele regel hield in de oefening iets over na kosten."
