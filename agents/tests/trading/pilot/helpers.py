"""Made-up markets for the Pilot, and the checks Laravel does on a report (api/app/Services/Trading/PilotContract.php)."""

import json
import random
import re

from blackdivision.departments.trading.lab.data import kind, timeframes
from blackdivision.departments.trading.lab.strategies import STRATEGIES
from blackdivision.departments.trading.lab.walkforward import SECONDS
from blackdivision.departments.trading.models import Candle
from blackdivision.departments.trading.pilot.engine import Series
from blackdivision.departments.trading.pilot.settings import STYLES, PilotSettings

FOUR = SECONDS["4h"]
START = 1_767_225_600  # 1 January 2026, 00:00 UTC
END = START + 500 * SECONDS["1d"]
PACE = {"15m": 0, "1h": 1, "4h": 2, "1d": 3}


def wild(seed: str, count: int, step: int = FOUR, size: float = 0.012, begin: int = START, drift: float = 0.0) -> list[Candle]:
    """A market that trends, turns, jumps and opens away from the last close."""
    rng = random.Random(seed)
    price, trend, out = rng.uniform(20, 3000), 0.0, []
    for i in range(count):
        if i % 25 == 0:
            trend = rng.uniform(-0.4, 0.4) * size
        o = price * (1 + rng.gauss(0, size / 6) + (rng.choice((-1, 1)) * size * 4 if rng.random() < 0.01 else 0))
        c = o * (1 + rng.gauss(trend + drift, size))
        high, low = max(o, c) * (1 + abs(rng.gauss(0, size / 2))), min(o, c) * (1 - abs(rng.gauss(0, size / 2)))
        out.append(Candle(begin + i * step, o, high, low, c, rng.uniform(1, 100)))
        price = c
    return out


def merge(candles: list[Candle], step: int) -> list[Candle]:
    """The same prices in longer candles, whole ones only."""
    out: dict[int, list[Candle]] = {}
    for c in candles:
        out.setdefault(c.ts // step * step, []).append(c)
    full = step // (candles[1].ts - candles[0].ts)
    return [Candle(ts, g[0].open, max(c.high for c in g), min(c.low for c in g), g[-1].close, sum(c.volume for c in g))
            for ts, g in sorted(out.items()) if len(g) == full]


def world(seed: str, settings: PilotSettings, count: int = 420, size: float = 0.012, drift: float = 0.0) -> Series:
    """Every market of the settings on its timeframe and the slower ones."""
    out: Series = {}
    for m in settings.markets:
        names = [t for t in timeframes(m) if SECONDS[t] >= SECONDS[settings.timeframe(m)]]
        base = names[0]
        rows = wild(f"{seed}:{m}", count, SECONDS[base], size, END - count * SECONDS[base], drift)  # they all end together
        for name in names:
            out[m, name] = rows if name == base else merge(rows, SECONDS[name])
    return out


def line(prices: list[float], step: int = FOUR, begin: int = START, reach: float = 0.001) -> list[Candle]:
    """Candles that open at the last close, for a story with known prices."""
    opens = [prices[0], *prices[:-1]]
    return [Candle(begin + i * step, o, max(o, c) * (1 + reach), min(o, c) * (1 - reach), c, 1.0) for i, (o, c) in enumerate(zip(opens, prices, strict=True))]


def check_report(r: dict, settings: PilotSettings, trial: bool = True) -> None:
    """Laravel's rules, once more in Python, so that a report it would refuse fails here first."""
    json.dumps(r, allow_nan=False)
    assert set(r) == {
        "disclaimer", "from", "to", "currency", "settings", "start", "equity", "cash", "net_return", "benchmark_return", "benchmark", "max_drawdown", "costs",
        "trades_count", "win_rate", "mean_trade", "interval", "verdict", "why", "status", "now", "risk", "markets", "positions", "trades", "equity_curve", "reviews",
        "log"}
    assert "Papier, geen echt geld, geen advies" in r["disclaimer"] and len(r["disclaimer"]) <= 300
    assert r["settings"] == settings.data() and r["from"] <= r["to"] and r["currency"] == "EUR"
    assert all(0 < len(r[k]) <= most for k, most in (("benchmark", 120), ("why", 600), ("now", 600)))
    assert r["status"] in ("trading", "waiting", "day_stop", "stopped")
    assert abs(r["equity"] / r["start"] - 1 - r["net_return"]) <= 0.001 and r["equity"] >= 0 and r["costs"] >= 0
    assert abs(r["cash"] + sum(p["value"] for p in r["positions"]) - r["equity"]) <= 0.005 * (len(r["positions"]) + 2) + 1e-6
    none = [r[k] is None for k in ("win_rate", "mean_trade", "interval")]
    assert r["trades_count"] > 0 or all(none)
    assert r["verdict"] == "none" or (r["trades_count"] >= 30 and r["interval"][0] >= 0)

    risk = r["risk"]
    assert set(risk) == {"per_trade", "setting", "exposure", "day_loss", "drawdown"}
    assert 0 < risk["per_trade"] <= risk["setting"] == settings.risk_per_trade
    assert risk["drawdown"] <= settings.max_drawdown + 1e-4 or r["status"] == "stopped"
    assert risk["day_loss"] <= settings.daily_loss + 1e-4 or r["status"] in ("day_stop", "stopped")

    for m in r["markets"]:
        assert set(m) == {"market", "timeframe", "rule", "rule_name", "params", "state", "why", "price", "trades", "net"}
        assert m["state"] in ("active", "paused", "cash") and 0 < len(m["why"]) <= 600 and "us" not in m["params"]
        if m["state"] == "active":
            assert m["market"] in settings.markets and m["rule"] in settings.strategies
            assert PACE[m["timeframe"]] >= PACE[STYLES[settings.style][kind(m["market"])]]
            assert STRATEGIES[m["rule"]].sets(m["market"], m["timeframe"])

    peak = max([r["start"], r["equity"], *(row[1] for row in r["equity_curve"])])
    assert len(r["positions"]) <= settings.max_positions
    for p in r["positions"]:
        assert set(p) == {"market", "side", "rule", "opened_ts", "entry", "stop", "target", "size", "value", "pnl"}
        assert p["entry"] > 0 and p["stop"] > 0 and p["size"] > 0
        assert p["entry"] * p["size"] <= settings.max_exposure * peak * 1.25
        assert (1 if p["side"] == "long" else -1) * (p["entry"] - p["stop"]) * p["size"] <= settings.risk_per_trade * peak * 1.25
    assert sum(p["entry"] * p["size"] for p in r["positions"]) <= settings.max_exposure * peak * 1.25
    assert len(r["trades"]) <= min(200, r["trades_count"])
    for t in [*r["trades"], *r["positions"]]:
        assert t["market"] in settings.markets and t["rule"] in settings.strategies
        assert t["side"] == "long" or (settings.shorts and kind(t["market"]) == "crypto")
    for t in r["trades"]:
        assert t["in_ts"] <= t["out_ts"] and t["costs"] > 0 and 0 < len(t["reason"]) <= 400
        assert set(t) == {"market", "side", "rule", "in_ts", "in_price", "out_ts", "out_price", "size", "costs", "pnl", "net", "reason"}

    stamps = [row[0] for row in r["equity_curve"]]
    assert len(stamps) <= 400 and all(a < b for a, b in zip(stamps, stamps[1:]))
    ids = [x["id"] for v in r["reviews"] for x in (v, *v["changes"])]
    assert len(ids) == len(set(ids)) and all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9:._-]{0,79}", i) for i in ids)
    assert len(r["reviews"]) <= 60 and len(r["log"]) <= 200
    for v in r["reviews"]:
        assert set(v) == {"id", "ts", "by", "summary", "good", "bad", "numbers", "changes"} and v["by"] in (("rules",) if trial else ("rules", "claude"))
        assert 0 < len(v["summary"]) <= 2000 and all(len(v[k]) <= 10 and all(0 < len(t) <= 600 for t in v[k]) for k in ("good", "bad"))
        assert set(v["numbers"]) == {"net", "costs", "benchmark", "trades"} and v["numbers"]["costs"] >= 0
        assert len(v["changes"]) <= 2
        for c in v["changes"]:
            assert set(c) == {"id", "kind", "market", "before", "after", "reason", "status", "effect"}
            assert c["status"] in ("applied", "proposed", "accepted", "rejected") and 0 < len(c["reason"]) <= 1000
    for e in r["log"]:
        assert set(e) == {"ts", "market", "kind", "text"} and 0 < len(e["text"]) <= 1000
        assert e["kind"] in ("look", "skip", "open", "close", "stop", "review", "change", "halt")
    texts = json.dumps(r, ensure_ascii=False)
    assert "\u2014" not in texts and "\u2013" not in texts and "nan" not in texts.lower().split()
