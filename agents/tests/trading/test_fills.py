from datetime import UTC, datetime

import pytest

from blackdivision.departments.trading.fills import fee, fill_price, stop_fill
from blackdivision.departments.trading.models import Candle, Position, Quote

Q = Quote(bid=99.0, ask=101.0)
T0 = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)


def _pos(side: str, entry: float = 100.0, stop: float = 95.0) -> Position:
    return Position(1, "BTC/EUR", side, "entry", 2.0, entry, stop, None, 0.5, T0)


def test_fill_long_open_at_ask_close_at_bid():
    assert fill_price("long", "open", Q) == 101.0
    assert fill_price("long", "close", Q) == 99.0


def test_fill_short_mirror():
    assert fill_price("short", "open", Q) == 99.0
    assert fill_price("short", "close", Q) == 101.0


def test_fill_rejects_unknown_side_or_action():
    with pytest.raises(ValueError):
        fill_price("flat", "open", Q)
    with pytest.raises(ValueError):
        fill_price("long", "hold", Q)


def test_fee_is_rate_times_notional():
    assert fee(1000.0, 0.0025) == pytest.approx(2.5)
    assert fee(-1000.0, 0.0025) == pytest.approx(2.5)


def test_round_trip_at_quote_costs_spread_and_two_fees():
    entry = fill_price("long", "open", Q)
    exit_ = fill_price("long", "close", Q)
    size = 10.0
    pnl = (exit_ - entry) * size - fee(entry * size, 0.0025) - fee(exit_ * size, 0.0025)
    assert pnl == pytest.approx(-20.0 - 2.525 - 2.475)


def test_stop_fill_touched_at_stop():
    assert stop_fill(_pos("long"), Candle(0, 98, 99, 94, 97, 1)) == 95.0
    assert stop_fill(_pos("short", stop=105.0), Candle(0, 102, 106, 101, 104, 1)) == 105.0


def test_stop_fill_gap_fills_at_open():
    assert stop_fill(_pos("long"), Candle(0, 93, 94, 90, 92, 1)) == 93.0  # opened below the stop: worse fill
    assert stop_fill(_pos("short", stop=105.0), Candle(0, 107, 108, 106, 107, 1)) == 107.0


def test_stop_not_touched_returns_none():
    assert stop_fill(_pos("long"), Candle(0, 98, 99, 95.01, 97, 1)) is None
    assert stop_fill(_pos("short", stop=105.0), Candle(0, 102, 104.99, 101, 104, 1)) is None


def test_stop_never_fills_better_than_the_stop():
    for open_ in (90.0, 94.0, 95.0, 97.0):
        got = stop_fill(_pos("long"), Candle(0, open_, max(open_, 96.0), 89.0, 91.0, 1))
        assert got is not None and got <= 95.0


def test_position_r_multiple_uses_initial_risk():
    p = _pos("long", entry=100.0, stop=95.0)
    assert p.risk_per_unit == 5.0
    assert p.r_multiple(110.0) == pytest.approx(2.0)
    moved = Position(1, "BTC/EUR", "long", "entry", 2.0, 100.0, 100.0, None, 0.5, T0, initial_stop=95.0)
    assert moved.r_multiple(105.0) == pytest.approx(1.0)
    short = _pos("short", entry=100.0, stop=104.0)
    assert short.r_multiple(96.0) == pytest.approx(1.0)


def test_position_without_known_risk_has_zero_r():
    flat = Position(1, "BTC/EUR", "long", "entry", 2.0, 100.0, 100.0, None, 0.5, T0)
    assert flat.r_multiple(120.0) == 0.0


def test_quote_mid_and_spread_rate():
    assert Q.mid == 100.0
    assert Q.spread_rate == pytest.approx(0.02)
