import pytest

from blackdivision.departments.trading.desk_state import Close, Proposal
from blackdivision.departments.trading.exit import Exit
from blackdivision.departments.trading.hedge import Hedge
from blackdivision.departments.trading.models import Quote
from blackdivision.departments.trading.risk import Risk

from .helpers import candles_from_closes, pos, state

MARKS = {"BTC/EUR": 40000.0, "ETH/EUR": 2000.0}
ATR5 = {"BTC/EUR": 120.0, "ETH/EUR": 8.0}


def _btc_long(notional: float, id: int = 1):
    return pos(id, pair="BTC/EUR", side="long", size=notional / 40000.0, entry=40000.0, stop=39000.0)


def test_no_hedge_below_30_percent():
    assert Hedge().decide(state([_btc_long(3000.0)], marks=MARKS), ATR5) is None


def test_hedge_opens_on_other_pair_when_net_above_30_percent():
    p = Hedge().decide(state([_btc_long(4000.0)], marks=MARKS), ATR5)
    assert isinstance(p, Proposal)
    assert (p.agent, p.pair, p.side, p.is_hedge) == ("hedge", "ETH/EUR", "short", True)


def test_hedge_sizes_to_15_percent():
    p = Hedge().decide(state([_btc_long(4000.0)], marks=MARKS), ATR5)
    # net +40% -> back to +15%: 25% of 10000 BTC-equivalent, ETH counted at 0.8 -> 3125 EUR of ETH
    assert p.size * MARKS["ETH/EUR"] == pytest.approx(3125.0)


def test_hedge_never_same_pair():
    btc_heavy = Hedge().decide(state([_btc_long(4000.0)], marks=MARKS), ATR5)
    eth_long = pos(2, pair="ETH/EUR", side="long", size=2.5, entry=2000.0, stop=1900.0)  # 5000 EUR -> 40% weighted
    eth_heavy = Hedge().decide(state([eth_long], marks=MARKS), ATR5)
    assert btc_heavy.pair == "ETH/EUR"
    assert eth_heavy.pair == "BTC/EUR" and eth_heavy.side == "short"
    assert eth_heavy.size * MARKS["BTC/EUR"] == pytest.approx(2500.0)  # 40% -> 15% on BTC at weight 1


def test_hedge_net_short_buys_the_other_pair():
    short = pos(1, pair="BTC/EUR", side="short", size=0.1, entry=40000.0, stop=41000.0)
    p = Hedge().decide(state([short], marks=MARKS), ATR5)
    assert (p.pair, p.side) == ("ETH/EUR", "long")


def test_hedge_has_two_atr_stop():
    p = Hedge().decide(state([_btc_long(4000.0)], marks=MARKS), ATR5)
    assert p.stop == pytest.approx(MARKS["ETH/EUR"] + 2 * ATR5["ETH/EUR"])


def test_hedge_closes_below_10_percent():
    hedge = pos(9, pair="ETH/EUR", side="short", agent="hedge", size=1.5625, entry=2000.0, stop=2016.0)
    decision = Hedge().decide(state([_btc_long(800.0), hedge], marks=MARKS), ATR5)  # underlying 8%
    assert decision == Close(9, "hedge", "netto blootstelling onder 10%, hedge niet meer nodig", at_stop=None)


def test_hedge_stays_while_underlying_exposure_remains():
    hedge = pos(9, pair="ETH/EUR", side="short", agent="hedge", size=1.5625, entry=2000.0, stop=2016.0)
    assert Hedge().decide(state([_btc_long(4000.0), hedge], marks=MARKS), ATR5) is None


def test_no_second_hedge_once_net_is_back_under_trigger():
    hedge = pos(9, pair="ETH/EUR", side="short", agent="hedge", size=1.5625, entry=2000.0, stop=2016.0)
    assert Hedge().net_exposure(state([_btc_long(4000.0), hedge], marks=MARKS)) == pytest.approx(0.15)


def _hedge_proposal(size: float, side: str = "short") -> Proposal:
    return Proposal("hedge", "ETH/EUR", side, size, 2020.0 if side == "short" else 1980.0, None, "hedge", is_hedge=True)


def test_risk_allows_hedge_that_lowers_net_exposure_above_half_gross():
    s = state([_btc_long(4500.0)], marks=MARKS)  # gross 45%
    q = Quote(bid=1999.9, ask=2000.1)
    p = _hedge_proposal(3750.0 / 2000.0)  # +37.5% gross -> 82.5%, net 45% -> 15%
    assert Risk().allows(s, p, q) == (True, "")


def test_risk_rejects_hedge_that_raises_net_exposure():
    s = state([_btc_long(4500.0)], marks=MARKS)
    ok, why = Risk().allows(s, _hedge_proposal(0.5, side="long"), Quote(bid=1999.9, ask=2000.1))
    assert not ok and "hedge" in why


def test_risk_rejects_hedge_above_full_gross():
    s = state([_btc_long(4500.0), pos(2, pair="BTC/EUR", size=0.1, entry=40000.0, stop=39000.0, agent="scalper")], marks=MARKS)
    ok, why = Risk().allows(s, _hedge_proposal(6000.0 / 2000.0), Quote(bid=1999.9, ask=2000.1))  # 85% + 60%
    assert not ok and "100%" in why


def test_exit_and_break_even_skip_hedges():
    hedge = pos(9, pair="ETH/EUR", side="short", agent="hedge", size=1.0, entry=2000.0, stop=2016.0)
    s = state([hedge], marks={"BTC/EUR": 40000.0, "ETH/EUR": 1900.0})  # +6R for the hedge
    falling = candles_from_closes([2100 - 3 * i for i in range(30)])
    assert Exit().decide(s, {"ETH/EUR": falling}) == []
    assert Risk().break_even(s) == []
    from blackdivision.departments.trading.models import Candle

    assert [c.position_id for c in Risk().stops(s, {"ETH/EUR": Candle(0, 2010, 2020, 2005, 2018, 1)})] == [9]


def test_hedge_that_points_the_same_way_as_the_exposure_is_closed():
    """The BTC long it hedged flipped to a short in one tick: the ETH short now adds exposure."""
    hedge = pos(9, pair="ETH/EUR", side="short", agent="hedge", size=1.5625, entry=2000.0, stop=2016.0)
    btc_short = pos(1, pair="BTC/EUR", side="short", size=0.1, entry=40000.0, stop=41000.0)
    decision = Hedge().decide(state([btc_short, hedge], marks=MARKS), ATR5)
    assert isinstance(decision, Close) and decision.position_id == 9
