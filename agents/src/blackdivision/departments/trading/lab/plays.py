"""Examples for the 3D stage: per rule one trade that worked and one that failed, from real past prices.

    python -m blackdivision.departments.trading.lab.plays        # writes web/src/trading3d/data/plays.json

The trades come from the same simulator as the lab, with the same costs, and with the stop the Pilot always sets. Out of all
trades a middling one is shown, not the best. Every check looks at candles up to the signal only: what the bots tick off is
what could be known at that moment.
"""

import argparse
import asyncio
import json
import math
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import httpx

from ..backtest import DISCLAIMER
from ..desk_state import nl
from ..feed import MARKETS, FeedError, KrakenFeed
from ..indicators import atr, bollinger, ema, rsi, sma
from ..models import Candle
from ..netguard import GuardedClient
from ..sessions import session
from .data import Series, fetch
from .simulate import Costs, Segment, Trade, simulate
from .strategies import STRATEGIES, Params, Plan, _previous_extreme, macd_lines, supertrend_lines, vwap_lines, with_stop

DATA = Path(__file__).resolve().parents[6] / "web" / "src" / "trading3d" / "data"
BEFORE, AFTER, LOWEST, MOST = 22, 3, 45, 70  # candles before the signal and after the exit; the whole play
Line = tuple[str, list[float]]
Row = tuple[str, int, int, float, str]  # text, from, to, price, bot

# rule -> (parameters shown, where to look for a good example, in this order)
SHOWN: dict[str, tuple[Params, list[tuple[str, str]]]] = {
    "ema_trend": ({"fast": 5, "slow": 30}, [("BTC/EUR", "1d"), ("ETH/EUR", "1d"), ("BTC/EUR", "4h")]),
    "donchian": ({"entry": 20, "exit": 10}, [("ETH/EUR", "4h"), ("BTC/EUR", "4h"), ("BTC/EUR", "1d")]),
    "momentum": ({"lookback": 20}, [("NVDAx/USD", "1d"), ("BTC/EUR", "1d"), ("ETH/EUR", "4h")]),
    "rsi_pullback": ({"rsi": 7, "low": 40, "trend": 50}, [("SPYx/USD", "1d"), ("BTC/EUR", "1d"), ("BTC/EUR", "4h")]),
    "bollinger": ({"period": 20, "width": 2.0}, [("BTC/EUR", "1d"), ("BTC/EUR", "4h"), ("ETH/EUR", "4h")]),
    "macd": ({"fast": 12, "slow": 26, "signal": 9}, [("AAPLx/USD", "1d"), ("BTC/EUR", "4h"), ("ETH/EUR", "1d")]),
    "supertrend": ({"period": 10, "width": 2.0}, [("AAPLx/USD", "1d"), ("ETH/EUR", "1d"), ("ETH/EUR", "4h")]),
    "keltner": ({"period": 20, "width": 1.5}, [("BTC/EUR", "1d"), ("ETH/EUR", "1d"), ("ETH/EUR", "4h")]),
    "opening_range": ({"target_r": 2.0, "until": 12}, [("BTC/EUR", "15m"), ("ETH/EUR", "15m"), ("BTC/EUR", "1h")]),
    "vwap_reversion": ({"width": 2.0, "after": 8}, [("ETH/EUR", "15m"), ("BTC/EUR", "15m"), ("BTC/EUR", "1h")]),
    "inside_bar": ({"trend": 20, "target_r": 2.0}, [("ETH/EUR", "4h"), ("BTC/EUR", "4h"), ("ETH/EUR", "1d")]),
    "engulfing_trend": ({"trend": 20, "target_r": 2.0}, [("BTC/EUR", "1d"), ("BTC/EUR", "4h"), ("ETH/EUR", "4h")]),
    "turtle": ({"entry": 20, "exit": 10, "stop_atr": 2.0}, [("TSLAx/USD", "1d"), ("BTC/EUR", "1d"), ("BTC/EUR", "4h")]),
}


def price(value: float) -> str:
    return nl(value, 0 if value >= 1000 else 2)


@dataclass(frozen=True)
class View:
    candles: list[Candle]
    at: int  # the signal
    params: Params
    closes: list[float]


def _ema_trend(v: View) -> tuple[list[Line], list[Row]]:
    fast, slow, i = ema(v.closes, int(v.params["fast"])), ema(v.closes, int(v.params["slow"])), v.at
    return ([(f"EMA {v.params['fast']}", fast), (f"EMA {v.params['slow']}", slow)], [
        (f"Bij de candle hiervoor stond het snelle gemiddelde nog onder het trage: {price(fast[i - 1])} om {price(slow[i - 1])}", i - 1, i - 1, slow[i - 1], "tracker"),
        (f"Nu staat het snelle gemiddelde ({v.params['fast']} candles) op {price(fast[i])}, boven het trage op {price(slow[i])}", i, i, fast[i], "predictor"),
    ])


def _channel(v: View, name: str) -> tuple[list[Line], list[Row]]:
    n, m, i = int(v.params["entry"]), int(v.params["exit"]), v.at
    top = _previous_extreme([c.high for c in v.candles], n, 1)
    bottom = _previous_extreme([c.low for c in v.candles], m, -1)
    return ([(f"Hoogste van {n}", top), (f"Laagste van {m}", bottom)], [
        (f"Het hoogste punt van de {n} candles hiervoor is {price(top[i])}", i - n, i - 1, top[i], "tracker"),
        (f"Deze candle sluit erboven, op {price(v.closes[i])}: een uitbraak", i, i, v.closes[i], "predictor"),
    ])


def _momentum(v: View) -> tuple[list[Line], list[Row]]:
    n, i = int(v.params["lookback"]), v.at
    before = [math.nan] * n + v.closes[:-n]
    return ([(f"Slotkoers {n} candles eerder", before)], [
        (f"{n} candles geleden sloot de koers op {price(before[i])}", i - n, i - n, before[i], "tracker"),
        (f"Nu sluit hij hoger, op {price(v.closes[i])}", i, i, v.closes[i], "predictor"),
    ])


def _rsi_pullback(v: View) -> tuple[list[Line], list[Row]]:
    n, i = int(v.params["trend"]), v.at
    trend, strength = sma(v.closes, n), rsi(v.closes, int(v.params["rsi"]))
    return ([(f"Gemiddelde van {n}", trend)], [
        (f"De koers staat met {price(v.closes[i])} boven het gemiddelde van {n} candles, {price(trend[i])}: de trend is omhoog", i, i, trend[i], "tracker"),
        (f"De RSI zakte naar {nl(strength[i], 0)}, onder de grens van {v.params['low']}: een korte terugval", i - 2, i, v.candles[i].low, "predictor"),
    ])


def _bollinger(v: View) -> tuple[list[Line], list[Row]]:
    n, i = int(v.params["period"]), v.at
    bands = bollinger(v.closes, n, v.params["width"])
    return ([("Bovenste band", [b[2] for b in bands]), ("Gemiddelde", [b[1] for b in bands]), ("Onderste band", [b[0] for b in bands])], [
        (f"De onderste band ligt op {price(bands[i][0])}: het gemiddelde min {nl(v.params['width'], 0)} keer de normale uitslag", i, i, bands[i][0], "tracker"),
        (f"De candle sluit eronder, op {price(v.closes[i])}: ver van het gemiddelde", i, i, v.closes[i], "predictor"),
    ])


def _macd(v: View) -> tuple[list[Line], list[Row]]:
    p, i = v.params, v.at
    line, mean = macd_lines(v.closes, int(p["fast"]), int(p["slow"]), int(p["signal"]))
    fast, slow = ema(v.closes, int(p["fast"])), ema(v.closes, int(p["slow"]))
    return ([(f"EMA {p['fast']}", fast), (f"EMA {p['slow']}", slow)], [
        (f"De MACD is het verschil tussen de twee gemiddelden: {nl(line[i], 2)}", i, i, slow[i], "tracker"),
        (f"Hij kruist zijn signaallijn: eerst {nl(mean[i - 1] - line[i - 1], 2)} eronder, nu {nl(line[i] - mean[i], 2)} erboven", i - 1, i, v.closes[i], "predictor"),
    ])


def _supertrend(v: View) -> tuple[list[Line], list[Row]]:
    i = v.at
    _, line = supertrend_lines(v.candles, int(v.params["period"]), v.params["width"])
    return ([("Supertrend", line)], [
        (f"De lijn lag nog boven de koers, op {price(line[i - 1])}: de trend was omlaag", i - 1, i - 1, line[i - 1], "tracker"),
        (f"Deze candle sluit erdoorheen, op {price(v.closes[i])}: de trend draait omhoog", i, i, v.closes[i], "predictor"),
    ])


def _keltner(v: View) -> tuple[list[Line], list[Row]]:
    n, k, i = int(v.params["period"]), v.params["width"], v.at
    mean, spread = ema(v.closes, n), atr(v.candles, n)
    top = [m + k * a for m, a in zip(mean, spread, strict=True)]
    return ([("Bovenkant kanaal", top), (f"EMA {n}", mean)], [
        (f"De bovenkant van het kanaal ligt op {price(top[i])}: het gemiddelde plus {nl(k, 1)} keer ATR", i, i, top[i], "tracker"),
        (f"De candle sluit erboven, op {price(v.closes[i])}: sterker dan een gewone beweging", i, i, v.closes[i], "predictor"),
    ])


def _opening_range(v: View) -> tuple[list[Line], list[Row]]:
    day, i = session(v.candles[v.at].ts, False)[0], v.at
    first = [j for j, c in enumerate(v.candles) if session(c.ts, False)[0] == day and session(c.ts, False)[1] < 60]
    top, bottom = max(v.candles[j].high for j in first), min(v.candles[j].low for j in first)
    today = [session(c.ts, False)[0] == day for c in v.candles]
    return ([("Hoogste punt eerste uur", [top if t else math.nan for t in today]), ("Laagste punt eerste uur", [bottom if t else math.nan for t in today])], [
        (f"Het eerste uur van de dag (UTC) liep van {price(bottom)} tot {price(top)}", first[0], first[-1], top, "tracker"),
        (f"Dit is de eerste candle die erboven sluit, op {price(v.closes[i])}", i, i, v.closes[i], "predictor"),
    ])


def _vwap(v: View) -> tuple[list[Line], list[Row]]:
    k, i, rows = v.params["width"], v.at, vwap_lines(v.candles)
    low = [m - k * s for m, s, _ in rows]
    start = i - rows[i][2] + 1
    return ([("VWAP van de dag", [r[0] for r in rows]), ("Ondergrens", low)], [
        (f"De gemiddelde prijs van vandaag, gewogen naar volume, is {price(rows[i][0])}", start, i, rows[i][0], "tracker"),
        (f"De candle sluit op {price(v.closes[i])}, onder de ondergrens van {price(low[i])}", i, i, v.closes[i], "predictor"),
    ])


def _inside_bar(v: View) -> tuple[list[Line], list[Row]]:
    n, i, c = int(v.params["trend"]), v.at, v.candles
    trend = sma(v.closes, n)
    inside = next(j for j in range(i - 1, 0, -1) if c[j].high <= c[j - 1].high and c[j].low >= c[j - 1].low)
    mother = inside - 1
    while mother > 0 and c[mother].high <= c[mother - 1].high and c[mother].low >= c[mother - 1].low:
        mother -= 1
    return ([(f"Gemiddelde van {n}", trend)], [
        (f"Een kleine candle past helemaal binnen de grote ervoor, tussen {price(c[mother].low)} en {price(c[mother].high)}", mother, inside, c[mother].high, "tracker"),
        (f"De koers staat boven het gemiddelde van {n} candles, {price(trend[i])}: de trend is omhoog", i, i, trend[i], "tracker"),
        (f"Deze candle sluit boven de grote, op {price(v.closes[i])}", i, i, v.closes[i], "predictor"),
    ])


def _engulfing(v: View) -> tuple[list[Line], list[Row]]:
    n, i, c = int(v.params["trend"]), v.at, v.candles
    trend = sma(v.closes, n)
    return ([(f"Gemiddelde van {n}", trend)], [
        (f"Eerst een rode candle, van {price(c[i - 1].open)} naar {price(c[i - 1].close)}", i - 1, i - 1, c[i - 1].open, "tracker"),
        (f"Dan een groene die hem helemaal omvat, tot {price(c[i].close)}", i, i, c[i].close, "predictor"),
        (f"De koers staat boven het gemiddelde van {n} candles, {price(trend[i])}: met de trend mee", i, i, trend[i], "tracker"),
    ])


EXPLAIN: dict[str, Callable[[View], tuple[list[Line], list[Row]]]] = {
    "ema_trend": _ema_trend, "donchian": lambda v: _channel(v, "donchian"), "momentum": _momentum, "rsi_pullback": _rsi_pullback,
    "bollinger": _bollinger, "macd": _macd, "supertrend": _supertrend, "keltner": _keltner, "opening_range": _opening_range,
    "vwap_reversion": _vwap, "inside_bar": _inside_bar, "engulfing_trend": _engulfing, "turtle": lambda v: _channel(v, "turtle"),
}
REASONS = {"rule": "De regel zegt: eruit", "stop": "Stop geraakt", "target": "Doel gehaald", "end": "Einde van de gegevens"}


def _fits(trade: Trade, plan: Plan, count: int) -> bool:
    """Long, a fresh signal, finished by itself, and short enough to show with some candles around it."""
    signal = trade.opened - 1
    return (trade.side == "long" and trade.reason != "end" and signal >= BEFORE and plan.enter[signal - 1] != 1
            and trade.closed + AFTER < count and trade.closed - signal + BEFORE + AFTER < MOST)


def _middling(trades: list[Trade], won: bool) -> Trade | None:
    """Not the best and not the worst: the one in the middle, of those that were open for a few candles."""
    rows = sorted((t for t in trades if (t.net > 0) == won and t.closed - t.opened >= 2), key=lambda t: t.net)
    return rows[len(rows) // 2] if rows else None


def play(key: str, market: str, timeframe: str, candles: list[Candle], costs: Costs, won: bool) -> dict | None:
    strategy, params = STRATEGIES[key], SHOWN[key][0]
    plan = with_stop(strategy.plan(candles, params), candles)
    trades = simulate(candles, [Segment(1, len(candles), plan)], costs, shorts=False).trades
    trade = _middling([t for t in trades if _fits(t, plan, len(candles))], won)
    if trade is None:
        return None
    signal, first_open = trade.opened - 1, candles[trade.opened].open
    stop = first_open - plan.stop[signal]
    target = first_open + plan.target[signal] if plan.target else None
    lines, rows = EXPLAIN[key](View(candles, signal, params, [c.close for c in candles]))
    risk = (trade.in_price - stop) / trade.in_price + 2 * costs.fee + costs.spread / 2
    where = "waar de regel hem zet" if strategy.plan(candles, params).stop is not None else "2 keer ATR onder de instap"
    rows = [*rows,
            ("De candle is gesloten, dus het signaal staat vast. De regel koopt op de volgende opening", signal, signal, candles[signal].close, "commander"),
            (f"Eerst de stop: {price(stop)}, {where}", signal, signal, stop, "maker"),
            (f"Bekend verlies als de stop valt: ongeveer {nl(risk * 100, 1)}% van de inzet, met kosten", signal, signal, stop, "reflector")]

    start = max(0, signal - max(BEFORE, max(signal - r[1] for r in rows) + 3))
    end = min(len(candles), max(trade.closed + AFTER + 1, start + LOWEST))
    start = max(0, min(start, end - LOWEST), end - MOST)
    if min(r[1] for r in rows) < start:
        rows = [(t, max(a, start), b, p, bot) for t, a, b, p, bot in rows]

    def shown(value: float | None) -> float | None:
        return None if value is None or value != value else round(value, 2)

    return {
        "key": key, "name": strategy.name, "market": market, "timeframe": timeframe, "outcome": "win" if won else "loss",
        "candles": [[c.ts, c.open, c.high, c.low, c.close] for c in candles[start:end]],
        "lines": [{"name": name, "values": [shown(v) for v in values[start:end]]} for name, values in lines],
        "signal": signal - start, "entry": {"i": trade.opened - start, "price": shown(trade.in_price)},
        "stop": shown(stop), "target": shown(target),
        "exit": {"i": trade.closed - start, "price": shown(trade.out_price), "reason": REASONS[trade.reason]},
        "net": round(trade.net, 6),
        "checks": [{"text": text, "from": a - start, "to": b - start, "price": shown(p), "ok": True, "bot": bot} for text, a, b, p, bot in rows],
    }


def plays(series: Series, costs: Costs) -> list[dict]:
    """Per rule the first market where both a trade that worked and one that failed can be shown."""
    out = []
    for key, (_, places) in SHOWN.items():
        for market, timeframe in places:
            candles = series.get((market, timeframe), [])
            pair = [play(key, market, timeframe, candles, costs, won) for won in (True, False)]
            if all(pair):
                out += pair
                break
        else:
            raise FeedError(f"no pair of examples for {key}")
    return out


async def load(pause: float = 1.1) -> Series:
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        return await fetch(KrakenFeed(GuardedClient(client, [])), list(MARKETS), pause=pause)


def write(path: Path, data: dict) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    path.write_text(text + "\n", encoding="utf-8", newline="\n")
    return len(text.encode())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write the examples for the 3D stage from real past prices.")
    parser.add_argument("--out", type=Path, default=DATA / "plays.json")
    args = parser.parse_args(argv)
    try:
        rows = plays(asyncio.run(load()), Costs())
    except FeedError as exc:
        print(f"Geen voorbeelden gemaakt: {exc}", file=sys.stderr)
        return 1
    size = write(args.out, {"made_at": datetime.now(UTC).isoformat(timespec="seconds"), "disclaimer": DISCLAIMER, "plays": rows})
    for r in rows:
        day = datetime.fromtimestamp(r["candles"][r["signal"]][0], UTC)
        print(f"{r['key']:16} {r['market']:9} {r['timeframe']:3} {r['outcome']:4} {day:%Y-%m-%d %H:%M} {nl(r['net'] * 100, 2)}% {r['exit']['reason']}")
    print(f"{len(rows)} voorbeelden, {size // 1000} kB: {args.out}")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
