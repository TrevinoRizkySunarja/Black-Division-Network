import pytest

from blackdivision.departments.trading.entry import Entry
from blackdivision.departments.trading.indicators import atr, rsi
from blackdivision.departments.trading.models import Quote

from .helpers import candles_from_closes, cut_at_cross, zigzag_v


def _quote(last: float) -> Quote:
    return Quote(bid=last - 0.01, ask=last + 0.01)


def _long_fixture() -> list[float]:
    closes = cut_at_cross(zigzag_v())
    assert 50 <= rsi(closes)[-1] <= 70  # the fixture itself is what it claims to be
    return closes


def test_entry_long_on_cross_with_rsi_in_band():
    closes = _long_fixture()
    p = Entry().propose("BTC/EUR", candles_from_closes(closes), 10000.0, _quote(closes[-1]))
    assert p is not None
    assert (p.agent, p.pair, p.side, p.is_hedge) == ("entry", "BTC/EUR", "long", False)


def test_no_entry_without_a_fresh_cross():
    closes = _long_fixture()
    one_more = closes + [closes[-1] + 0.2]  # still above, but the cross was the bar before
    assert Entry().propose("BTC/EUR", candles_from_closes(one_more), 10000.0, _quote(one_more[-1])) is None


def test_no_entry_when_rsi_above_70():
    v = [100 - 0.2 * i for i in range(80)] + [84 + 0.6 * j for j in range(80)]
    closes = cut_at_cross(v)
    assert rsi(closes)[-1] > 70
    assert Entry().propose("BTC/EUR", candles_from_closes(closes), 10000.0, _quote(closes[-1])) is None


def test_entry_short_mirror():
    closes = cut_at_cross([200 - c for c in zigzag_v()], up=False)
    assert 30 <= rsi(closes)[-1] <= 50
    p = Entry().propose("ETH/EUR", candles_from_closes(closes), 10000.0, _quote(closes[-1]))
    assert p is not None and p.side == "short" and p.pair == "ETH/EUR"
    assert p.stop > closes[-1]


def test_stop_is_one_and_half_atr():
    closes = _long_fixture()
    candles = candles_from_closes(closes)
    q = _quote(closes[-1])
    p = Entry().propose("BTC/EUR", candles, 10000.0, q)
    distance = 1.5 * atr(candles, 14)[-1]
    assert p.stop == pytest.approx(q.ask - distance)
    assert p.size == pytest.approx(0.01 * 10000.0 / distance)  # risks 1% of equity
    assert p.target == pytest.approx(q.ask + 2 * distance)  # +2R, which Exit closes at


def test_reason_text_mentions_ema_and_rsi():
    closes = _long_fixture()
    p = Entry().propose("BTC/EUR", candles_from_closes(closes), 10000.0, _quote(closes[-1]))
    assert p.reason == f"EMA20 kruist boven EMA50, RSI {round(rsi(closes)[-1])}, stop 1,5×ATR"


def test_no_entry_on_too_little_history():
    closes = _long_fixture()[-40:]
    assert Entry().propose("BTC/EUR", candles_from_closes(closes), 10000.0, _quote(closes[-1])) is None
