"""Walk-forward: choose the parameters on a training window, trade the next, unseen window, roll on. Only the unseen
windows count. The result of one strategy on one market, as the record Laravel stores.
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from statistics import fmean

from ..models import Candle
from .evidence import Half, Interval, block_bootstrap, judge
from .simulate import Costs, Outcome, Segment, drawdown, hold, returns, sharpe, simulate
from .strategies import STRATEGIES, Params, Plan, Strategy

SECONDS = {"5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400}
WINDOWS = {"5m": (2016, 576), "15m": (240, 60), "1h": (240, 60), "4h": (240, 60), "1d": (240, 60)}  # candles: (training, unseen)
MIN_TRAINING_TRADES = 3
YEAR = 365 * 86400
SHOWN_CANDLES = 300
EQUITY_POINTS = 400


@dataclass(frozen=True)
class Job:
    strategy: str
    pair: str
    timeframe: str
    side: str  # "long" | "long_short"
    candles: list[Candle]
    costs: Costs
    tried: int  # every combination in the whole run, for the correction
    params: Params | None = None  # one fixed set instead of a choice per window (a test somebody asked for)

    @property
    def id(self) -> str:
        return f"{self.strategy}:{self.pair.replace('/', '-')}:{self.timeframe}:{self.side}"


@dataclass(frozen=True)
class Walk:
    start: int  # first unseen candle
    outcome: Outcome
    chosen: list[Params]  # one set per window


def score(candles: list[Candle], plan: Plan, start: int, end: int, costs: Costs, shorts: bool) -> tuple[bool, float]:
    """(did it trade enough to say anything, Sharpe after costs) on candles start..end-1."""
    seen = simulate(candles, [Segment(start, end, plan)], costs, shorts)
    return len(seen.trades) >= MIN_TRAINING_TRADES, sharpe(returns(seen.equity), 1.0)


def choose(candles: list[Candle], plans: list[Plan], start: int, end: int, costs: Costs, shorts: bool) -> int:
    """The best Sharpe on the training window, after costs. A set that hardly traded there only wins from the same."""
    if len(plans) == 1:
        return 0
    scores = [score(candles, plan, start, end, costs, shorts) for plan in plans]
    return scores.index(max(scores))  # a tie goes to the first set of the grid


def walk(candles: list[Candle], strategy: Strategy, train: int, test: int, costs: Costs, shorts: bool,
         sets: list[Params] | None = None) -> Walk:
    if len(candles) <= train:
        raise ValueError(f"{len(candles)} candles are not enough for a training window of {train}")
    sets = strategy.grid if sets is None else sets
    plans = [strategy.plan(candles, params) for params in sets]
    segments, chosen = [], []
    for start in range(train, len(candles), test):
        best = choose(candles, plans, start - train, start, costs, shorts)
        segments.append(Segment(start, min(start + test, len(candles)), plans[best]))
        chosen.append(sets[best])
    return Walk(train, simulate(candles, segments, costs, shorts), chosen)


def _iso(ts: int) -> str:
    return datetime.fromtimestamp(ts, UTC).isoformat()


def _curve(candles: list[Candle], width: int, mine: list[float], benchmark: list[float]) -> list[list[float]]:
    rows = [[candles[0].ts, 1.0, 1.0]]
    rows += [[c.ts + width, round(a, 5), round(b, 5)] for c, a, b in zip(candles, mine, benchmark, strict=True)]
    if len(rows) <= EQUITY_POINTS:
        return rows
    step = (len(rows) - 1) / (EQUITY_POINTS - 1)
    return [rows[round(i * step)] for i in range(EQUITY_POINTS)]


@dataclass(frozen=True)
class Evidence:
    interval: Interval
    sharpe: float
    verdict: str
    why: str


def evidence(done: Walk, benchmark: list[float], width: int, seed: str, tried: int) -> Evidence:
    """What the unseen candles say: the margin of the average trade and the verdict."""
    per_year, trades = YEAR / width, done.outcome.trades
    interval = block_bootstrap([t.net for t in trades], seed)
    mine, theirs = returns(done.outcome.equity), returns(benchmark)
    middle = len(mine) // 2
    halves = []
    for part, first in ((slice(0, middle), True), (slice(middle, None), False)):
        inside = [t.net for t in trades if (t.opened - done.start < middle) == first]
        halves.append(Half(fmean(inside) if inside else 0.0, sharpe(mine[part], per_year), sharpe(theirs[part], per_year)))
    my_sharpe, their_sharpe = sharpe(mine, per_year), sharpe(theirs, per_year)
    return Evidence(interval, my_sharpe, *judge(len(trades), interval, tried, my_sharpe, their_sharpe, halves))


def public(params: Params) -> Params:
    """Without the switch for the New York session: that belongs to the market and is not a choice."""
    return {k: v for k, v in params.items() if k != "us"}


def run_job(job: Job) -> dict:
    strategy, candles, shorts = STRATEGIES[job.strategy], job.candles, job.side == "long_short"
    width = SECONDS[job.timeframe]
    sets = strategy.sets(job.pair, job.timeframe)
    if job.params:
        sets = [{**sets[0], **job.params}]
    done = walk(candles, strategy, *WINDOWS[job.timeframe], job.costs, shorts, sets)
    trades, equity = done.outcome.trades, done.outcome.equity
    unseen = candles[done.start:]
    benchmark = hold(candles, done.start, len(candles), job.costs)
    found = evidence(done, benchmark, width, job.id, job.tried)
    nets, interval = [t.net for t in trades], found.interval

    won, lost = sum(n for n in nets if n > 0), -sum(n for n in nets if n < 0)
    shown = unseen[-SHOWN_CANDLES:]
    # Without trades these figures do not exist, and one trade has no spread: null, never a made-up zero.
    margin = [round(interval.low, 6), round(interval.high, 6)] if len(nets) > 1 else None
    return {
        "id": job.id, "strategy": strategy.key, "name": strategy.name,
        "rule": strategy.rule + (" Omgekeerd gaat hij short; dat is gesimuleerd." if shorts else ""),
        "pair": job.pair, "timeframe": job.timeframe, "side": job.side, "from": _iso(unseen[0].ts), "to": _iso(unseen[-1].ts + width),
        "params": public(done.chosen[-1]), "combinations": len(sets),
        "net_return": round(equity[-1] - 1, 6), "benchmark_return": round(benchmark[-1] - 1, 6),
        "max_drawdown": round(drawdown(equity), 6), "benchmark_drawdown": round(drawdown(benchmark), 6),
        "trades": len(trades), "win_rate": round(sum(n > 0 for n in nets) / len(nets), 4) if nets else None,
        "profit_factor": round(won / lost, 3) if lost > 0 else None,  # undefined without a losing trade
        "sharpe": round(found.sharpe, 3) if nets else None, "mean_trade": round(interval.mean, 6) if nets else None,
        "interval": margin, "verdict": found.verdict, "why": found.why,
        "candles": [[c.ts, c.open, c.high, c.low, c.close] for c in shown],
        "trades_list": [{"side": t.side, "in_ts": t.in_ts, "in_price": round(t.in_price, 2), "out_ts": t.out_ts,
                         "out_price": round(t.out_price, 2), "net": round(t.net, 6)} for t in trades if t.in_ts >= shown[0].ts],
        "equity": _curve(unseen, width, equity, benchmark),
    }
