from blackdivision.departments.trading.desk_state import Close
from blackdivision.departments.trading.exit import Exit
from blackdivision.departments.trading.indicators import ema

from .helpers import candles_from_closes, pos, state

RISING = [100 + 0.1 * i for i in range(30)]
# rising, then three falling bars: EMA(9) turns down on the last two candles
STALLING = RISING + [102.0, 101.0, 100.0]


def _marks(btc: float) -> dict[str, float]:
    return {"BTC/EUR": btc, "ETH/EUR": 50.0}


def test_fixture_ema9_turns_down_twice():
    e = ema(STALLING, 9)
    assert e[-1] < e[-2] < e[-3]
    r = ema(RISING, 9)
    assert r[-1] > r[-2]


def test_exit_on_stall_after_half_r():
    p = pos(1, entry=100.0, stop=98.0)  # R = 2
    closes = Exit().decide(state([p], marks=_marks(101.2)), {"BTC/EUR": candles_from_closes(STALLING)})  # +0.6R
    assert closes == [Close(1, "exit", "momentum stalt bij +0,6R (EMA9 twee candles omlaag)", at_stop=None)]


def test_exit_on_stall_short_mirror():
    p = pos(1, side="short", entry=100.0, stop=102.0)
    mirror = [200 - c for c in STALLING]
    closes = Exit().decide(state([p], marks=_marks(98.8)), {"BTC/EUR": candles_from_closes(mirror)})
    assert [c.position_id for c in closes] == [1]


def test_no_exit_below_half_r():
    p = pos(1, entry=100.0, stop=98.0)
    assert Exit().decide(state([p], marks=_marks(100.8)), {"BTC/EUR": candles_from_closes(STALLING)}) == []  # +0.4R


def test_no_exit_while_momentum_holds():
    p = pos(1, entry=100.0, stop=98.0)
    assert Exit().decide(state([p], marks=_marks(101.5)), {"BTC/EUR": candles_from_closes(RISING)}) == []


def test_exit_at_two_r():
    p = pos(1, entry=100.0, stop=98.0)
    closes = Exit().decide(state([p], marks=_marks(104.0)), {"BTC/EUR": candles_from_closes(RISING)})
    assert closes == [Close(1, "exit", "doel +2R bereikt", at_stop=None)]


def test_exit_at_two_r_after_break_even_move():
    p = pos(1, entry=100.0, stop=100.0, initial_stop=98.0)
    closes = Exit().decide(state([p], marks=_marks(104.0)), {"BTC/EUR": candles_from_closes(RISING)})
    assert [c.reason for c in closes] == ["doel +2R bereikt"]


def test_exit_at_target_price():
    scalp = pos(1, agent="scalper", entry=100.0, stop=99.8, target=100.3)
    closes = Exit().decide(state([scalp], marks=_marks(100.31)), {"BTC/EUR": candles_from_closes(RISING)})
    assert closes == [Close(1, "exit", "doel 100,30 bereikt", at_stop=None)]


def test_exit_without_candles_still_checks_targets():
    p = pos(1, entry=100.0, stop=98.0)
    assert [c.reason for c in Exit().decide(state([p], marks=_marks(104.0)), {})] == ["doel +2R bereikt"]
