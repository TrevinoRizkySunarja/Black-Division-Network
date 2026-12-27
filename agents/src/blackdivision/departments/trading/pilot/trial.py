"""Proefrit: the same engine over old prices, from the first moment every market has enough candles behind it."""

from ..feed import FeedError
from ..lab.data import INTERVALS, timeframes
from ..lab.simulate import Costs
from ..lab.walkforward import SECONDS
from .choose import TRAIN
from .engine import Series, new_state, step
from .report import report
from .settings import PilotSettings


def timeframes_for(market: str, settings: PilotSettings) -> list[str]:
    """The timeframe of the style and every slower one, for when the Pilot slows down."""
    own = [t for t in INTERVALS if t in timeframes(market)]
    return own[own.index(settings.timeframe(market)):]


def period(settings: PilotSettings, series: Series) -> tuple[int, int]:
    """(start, end): every candle after the start is unseen, and at the start each market has 240 candles to learn from."""
    starts, ends = [], []
    for market in settings.markets:
        key = (market, settings.timeframe(market))
        rows = series.get(key, [])
        if len(rows) <= TRAIN:
            raise FeedError(f"{market}: te weinig candles van {key[1]} voor een proefrit")
        starts.append(rows[TRAIN - 1].ts + SECONDS[key[1]])
        ends.append(rows[-1].ts + SECONDS[key[1]])
    if max(starts) >= min(ends):
        raise FeedError("de markten hebben samen te weinig gelijke dagen voor een proefrit")
    return max(starts), min(ends)


def until(series: Series, at: int) -> Series:
    return {key: [c for c in rows if c.ts + SECONDS[key[1]] <= at] for key, rows in series.items()}


def one_part(state: dict, settings: PilotSettings, series: Series, at: int, costs: Costs) -> dict:
    return step(state, settings, until(series, at), costs)


def run(settings: PilotSettings, series: Series, costs: Costs = Costs()) -> dict:
    """The whole trial in one go: the report. The rules always choose here, never Claude."""
    start, end = period(settings, series)
    return report(one_part(new_state(settings, start), settings, series, end, costs), settings)


def moments(settings: PilotSettings, series: Series, parts: int = 10) -> tuple[int, list[int]]:
    """(start, the ends of equal parts), so that a job can say how far it is."""
    start, end = period(settings, series)
    return start, sorted({start + round((end - start) * i / parts) for i in range(1, parts + 1)})
