import pytest

from blackdivision.departments.trading.indicators import atr, bollinger
from blackdivision.departments.trading.models import Quote
from blackdivision.departments.trading.scalper import COST_NOTE, Scalper

from .helpers import candles_from_closes

CALM = [100 + 0.1 * (-1) ** i for i in range(40)]
DIP = CALM + [99.4]  # closes below the lower Bollinger band
UP5 = [90 + 0.05 * i for i in range(60)]  # 5-minute EMA(50) slopes up
Q = Quote(bid=99.39, ask=99.41)


def _ones(closes: list[float]):
    return candles_from_closes(closes, step=60, wick=0.05)


def _propose(fee_rate: float, closes=DIP, fives=UP5, quote=Q, open_scalps=0, last_hour=0, loud=False):
    s = Scalper(fee_rate)
    p = s.propose("BTC/EUR", _ones(closes), candles_from_closes(fives), 10000.0, quote, open_scalps, last_hour, loud)
    return s, p


def test_fixture_dips_below_lower_band():
    lower, middle, _ = bollinger(DIP)[-1]
    assert DIP[-1] < lower
    assert (middle - Q.ask) / Q.ask < 3 * (2 * 0.0025 + Q.spread_rate)  # too small a move at the default fee
    assert (middle - Q.ask) / Q.ask > 3 * (2 * 0.0001 + Q.spread_rate)


def test_scalper_blocked_by_costs_at_default_fee():
    s, p = _propose(0.0025)
    assert p is None
    assert s.last_block_reason == "kosten te hoog voor scalpen"
    assert COST_NOTE == "kosten te hoog voor scalpen"


def test_scalper_trades_when_fee_tiny():
    s, p = _propose(0.0001)
    assert p is not None and s.last_block_reason is None
    _, middle, _ = bollinger(DIP)[-1]
    assert (p.agent, p.side, p.is_hedge) == ("scalper", "long", False)
    assert p.target == pytest.approx(middle)
    assert p.stop == pytest.approx(Q.ask - 0.5 * atr(_ones(DIP), 14)[-1])
    assert p.size == pytest.approx(0.01 * 10000.0 / (Q.ask - p.stop))


def test_scalper_short_mirror():
    spike = [200 - c for c in DIP]
    down5 = [110 - 0.05 * i for i in range(60)]
    s, p = _propose(0.0001, closes=spike, fives=down5, quote=Quote(bid=100.59, ask=100.61))
    assert p is not None and p.side == "short" and p.stop > 100.59


def test_scalper_needs_the_5m_trend():
    flat_down = [110 - 0.05 * i for i in range(60)]
    s, p = _propose(0.0001, fives=flat_down)
    assert p is None


def test_scalper_limits_open_and_hourly():
    s, p = _propose(0.0001, open_scalps=3)
    assert p is None and "3" in s.last_block_reason
    s, p = _propose(0.0001, last_hour=6)
    assert p is None and "6" in s.last_block_reason
    assert _propose(0.0001, open_scalps=2, last_hour=5)[1] is not None


def test_scalper_idle_when_loud():
    s, p = _propose(0.0001, loud=True)
    assert p is None and "nieuws" in s.last_block_reason


def test_no_signal_inside_the_bands():
    s, p = _propose(0.0001, closes=CALM)
    assert p is None and s.last_block_reason is None
