"""The Pilot by hand: a trial run over real past prices, or the instructions it works with. Nothing is stored or sent.

    python -m blackdivision.departments.trading.pilot trial --style swing --markets BTC/EUR ETH/EUR --risk gewoon
    python -m blackdivision.departments.trading.pilot trial --style day --rules opening_range inside_bar --json
    python -m blackdivision.departments.trading.pilot instructions
"""

import argparse
import asyncio
import json
import sys

import httpx
from pydantic import ValidationError

from ..feed import MARKETS, FeedError, KrakenFeed
from ..lab.data import Series, fetch_some
from ..lab.evidence import VERDICTS
from ..lab.strategies import STRATEGIES
from ..netguard import GuardedClient
from .mind import instructions
from .settings import RISK, STYLES, PilotSettings
from .trial import run, timeframes_for
from .words import eur, local_day, pct, share, times


async def load(settings: PilotSettings) -> Series:
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        return await fetch_some(KrakenFeed(GuardedClient(client, [])), [(m, t) for m in settings.markets for t in timeframes_for(m, settings)])


def told(r: dict) -> str:
    """The report for people: the outcome first, then what it changed on the way."""
    lines = [
        f"Proefrit van de Pilot, {r['from']} tot {r['to']}. {r['disclaimer']}", "",
        f"Geld:            {eur(r['start'])} -> {eur(r['equity'])} ({pct(r['net_return'])} na {eur(r['costs'])} kosten)",
        f"Vasthouden:      {pct(r['benchmark_return'])}", f"Diepste daling:  {share(r['max_drawdown'])}",
        f"Trades:          {r['trades_count']}" + (f", {share(r['win_rate'], 0)} met winst" if r["win_rate"] is not None else ""),
        f"Bewijs:          {VERDICTS[r['verdict']]}. {r['why']}", f"Nu:              {r['now']}", "", "Per markt",
    ]
    states = {"active": "aan", "paused": "gepauzeerd", "cash": "in kas"}
    lines += [f"  {m['market']:<10} {m['timeframe']:<4} {m['rule_name'] or 'geen regel':<30} {states[m['state']]:<10} {times(m['trades'], 'trade'):>10}  {pct(m['net']):>8}"
              for m in r["markets"]]
    changes = [(v["ts"], c) for v in r["reviews"] for c in v["changes"]]
    lines += ["", f"Aanpassingen ({len(changes)}, uit de laatste {len(r['reviews'])} terugblikken)"]
    lines += [f"  {local_day(ts)}  {c['reason']}{' ' + c['effect'] if c['effect'] else ''}" for ts, c in changes] or ["  Geen. Er was geen reden met genoeg cijfers erachter."]
    return "\n".join([*lines, "", "Een proefrit op oude koersen belooft niets over nieuwe."])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m blackdivision.departments.trading.pilot", description="The practice agent. Fake money, real past prices.")
    commands = parser.add_subparsers(dest="command", required=True)
    trial = commands.add_parser("trial", help="run the Pilot over old prices")
    trial.add_argument("--style", choices=list(STYLES), default="swing")
    trial.add_argument("--markets", nargs="+", choices=MARKETS, default=["BTC/EUR", "ETH/EUR"], metavar="MARKET")
    trial.add_argument("--rules", nargs="+", choices=list(STRATEGIES), metavar="RULE")
    trial.add_argument("--risk", choices=list(RISK), default="gewoon")
    trial.add_argument("--strict", action="store_true", help="only trade a rule with evidence")
    trial.add_argument("--shorts", action="store_true", help="simulated shorts, crypto only")
    trial.add_argument("--json", action="store_true", help="the whole report, as Laravel gets it")
    commands.add_parser("instructions", help="print what the Pilot is told to do")
    args = parser.parse_args(argv)
    if args.command == "instructions":
        print(instructions())
        return 0
    try:
        settings = PilotSettings(markets=args.markets, style=args.style, shorts=args.shorts, evidence="strict" if args.strict else "explore",
                                 **RISK[args.risk], **({"strategies": args.rules} if args.rules else {}))
        r = run(settings, asyncio.run(load(settings)))
    except ValidationError:  # argparse has checked the rest
        print("Deze regels werken alleen op korte candles. Kies --style day of andere regels.", file=sys.stderr)
        return 1
    except FeedError as exc:
        print(f"Geen proefrit: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(r, ensure_ascii=False, indent=1) if args.json else told(r))
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
