from datetime import UTC, datetime, timedelta

import pytest

from blackdivision.departments.trading import desk_state
from blackdivision.departments.trading.desk_state import Close, Proposal, StopMove, day_start, next_day_start
from blackdivision.departments.trading.models import Candle, Quote
from blackdivision.departments.trading.risk import Risk

from .helpers import pos, state

Q = Quote(bid=99.99, ask=100.01)


def _proposal(size: float = 10.0, stop: float = 99.0, side: str = "long", agent: str = "entry", pair: str = "BTC/EUR") -> Proposal:
    return Proposal(agent=agent, pair=pair, side=side, size=size, stop=stop, target=None, reason="test")


def test_size_risks_one_percent():
    assert Risk().size_for(10000, 100, 98) == pytest.approx(50.0)
    assert Risk().size_for(10000, 100, 102) == pytest.approx(50.0)


def test_allows_a_normal_entry():
    assert Risk().allows(state(), _proposal(size=10.0, stop=99.0), Q) == (True, "")


def test_rejects_when_exposure_would_exceed_half():
    open_ = pos(size=40.0, entry=100.0, stop=99.0)  # 4000 of 10000 open
    ok, why = Risk().allows(state([open_]), _proposal(size=15.0, stop=99.5, agent="scalper"), Q)  # +1500 -> 55%
    assert not ok and "50%" in why


def test_rejects_more_than_one_percent_risk():
    ok, why = Risk().allows(state(), _proposal(size=20.0, stop=94.0), Q)  # 20 * 6.01 = 120 > 100
    assert not ok and "1%" in why


def test_rejects_stop_on_the_wrong_side():
    assert Risk().allows(state(), _proposal(stop=101.0), Q)[0] is False
    assert Risk().allows(state(), _proposal(side="short", stop=99.0), Q)[0] is False


def test_rejects_third_position_same_pair_agent():
    two = [pos(1, size=1.0, stop=99.0), pos(2, size=1.0, stop=99.0)]
    ok, why = Risk().allows(state(two), _proposal(size=1.0), Q)
    assert not ok and "2" in why
    assert Risk().allows(state(two), _proposal(size=1.0, pair="ETH/EUR"), Q)[0] is True
    assert Risk().allows(state(two), _proposal(size=1.0, agent="scalper"), Q)[0] is True


def test_rejects_entries_when_loud():
    ok, why = Risk().allows(state(news_loud=True), _proposal(), Q)
    assert not ok and "nieuws" in why


def test_rejects_entries_when_halted():
    ok, why = Risk().allows(state(halted=True), _proposal(), Q)
    assert not ok and "gestopt" in why


def test_rejects_entries_once_daily_loss_reached_even_before_halt_is_posted():
    ok, _ = Risk().allows(state(equity=9700.0, day_start=10000.0), _proposal(), Q)
    assert not ok


def test_must_halt_at_three_percent_daily_loss():
    risk = Risk()
    assert risk.daily_loss_used(state(equity=9700.0, day_start=10000.0)) == pytest.approx(0.03)
    assert risk.must_halt(state(equity=9700.0, day_start=10000.0)) is True
    assert risk.must_halt(state(equity=9701.0, day_start=10000.0)) is False
    assert risk.daily_loss_used(state(equity=10500.0, day_start=10000.0)) == 0.0


def test_exposure_is_gross_notional_over_equity():
    positions = [pos(1, size=20.0), pos(2, side="short", pair="ETH/EUR", size=10.0, stop=105.0)]
    assert Risk().exposure(state(positions, marks={"BTC/EUR": 100.0, "ETH/EUR": 50.0})) == pytest.approx(0.25)


def test_cap_size_trims_to_exposure_room():
    open_ = pos(size=40.0, entry=100.0, stop=99.0)
    trimmed = Risk().cap_size(state([open_]), _proposal(size=50.0, stop=99.0), Q)
    assert trimmed.size == pytest.approx(1000.0 / 100.01)  # 5000 cap - 4000 open, at the ask
    assert "ingekort" in trimmed.reason
    assert Risk().allows(state([open_]), trimmed, Q)[0] is True


def test_cap_size_leaves_small_entries_alone():
    p = _proposal(size=10.0)
    assert Risk().cap_size(state(), p, Q) is p


def test_stop_close_uses_candle_low_for_long():
    long_ = pos(1, side="long", stop=95.0)
    short = pos(2, side="short", stop=105.0, pair="ETH/EUR")
    candles = {"BTC/EUR": Candle(0, 97, 99, 94.5, 96, 1), "ETH/EUR": Candle(0, 101, 104.9, 99, 104, 1)}
    assert Risk().stops(state([long_, short]), candles) == [Close(1, "risk", "stop geraakt", at_stop=95.0)]


def test_stop_close_uses_candle_high_for_short():
    short = pos(2, side="short", stop=105.0, pair="ETH/EUR")
    closes = Risk().stops(state([short]), {"ETH/EUR": Candle(0, 106, 107, 105.5, 106, 1)})
    assert closes == [Close(2, "risk", "stop geraakt (gat)", at_stop=106.0)]


def test_stop_from_quote_when_no_new_candle():
    long_ = pos(1, side="long", stop=95.0)
    closes = Risk().stops(state([long_]), {}, quotes={"BTC/EUR": Quote(bid=94.0, ask=94.2)})
    assert closes == [Close(1, "risk", "stop geraakt (laatste koers)", at_stop=94.0)]


def test_break_even_after_one_r():
    p = pos(1, entry=100.0, stop=95.0)
    assert Risk().break_even(state([p], marks={"BTC/EUR": 104.9, "ETH/EUR": 1.0})) == []
    assert Risk().break_even(state([p], marks={"BTC/EUR": 105.0, "ETH/EUR": 1.0})) == [StopMove(1, 100.0, "stop naar instap na +1R")]
    done = pos(1, entry=100.0, stop=100.0, initial_stop=95.0)
    assert Risk().break_even(state([done], marks={"BTC/EUR": 110.0, "ETH/EUR": 1.0})) == []


def test_break_even_short():
    p = pos(1, side="short", entry=100.0, stop=104.0)
    assert Risk().break_even(state([p], marks={"BTC/EUR": 96.0, "ETH/EUR": 1.0})) == [StopMove(1, 100.0, "stop naar instap na +1R")]


def test_day_start_uses_amsterdam_midnight_across_dst():
    utc = lambda *a: datetime(*a, tzinfo=UTC)  # noqa: E731
    # Winter (CET, UTC+1) and summer (CEST, UTC+2), on both sides of both 2026 switches (29 Mar, 25 Oct).
    assert day_start(utc(2026, 3, 29, 12, 0)) == utc(2026, 3, 28, 23, 0)  # switch day: midnight was still CET
    assert day_start(utc(2026, 3, 30, 8, 0)) == utc(2026, 3, 29, 22, 0)
    assert day_start(utc(2026, 10, 25, 12, 0)) == utc(2026, 10, 24, 22, 0)  # switch day: midnight was still CEST
    assert day_start(utc(2026, 10, 26, 8, 0)) == utc(2026, 10, 25, 23, 0)
    assert day_start(utc(2026, 3, 28, 23, 30)) == utc(2026, 3, 28, 23, 0)  # 00:30 in Amsterdam: a new day
    assert day_start(utc(2026, 3, 28, 22, 30)) == utc(2026, 3, 27, 23, 0)  # 23:30 in Amsterdam: still yesterday
    assert next_day_start(utc(2026, 3, 28, 23, 30)) == utc(2026, 3, 29, 22, 0)  # the 23-hour day
    assert next_day_start(utc(2026, 10, 24, 23, 0)) == utc(2026, 10, 25, 23, 0)  # the 25-hour day


def test_amsterdam_fallback_rule_matches_tzdata():
    try:
        from zoneinfo import ZoneInfo

        ams = ZoneInfo("Europe/Amsterdam")
    except Exception:
        pytest.skip("no tzdata on this machine; the fallback rule is what the DST test above checks")
    t = datetime(2024, 1, 1, tzinfo=UTC)
    while t < datetime(2030, 1, 1, tzinfo=UTC):
        assert desk_state._eu_offset(t) == t.astimezone(ams).utcoffset()
        t += timedelta(hours=7)


def test_rejects_a_size_that_is_not_positive():
    for size in (0.0, -1.0):
        allowed, why = Risk().allows(state(), Proposal("entry", "BTC/EUR", "long", size, 95.0, None, "r"), Quote(99.9, 100.1))
        assert not allowed and "niet positief" in why
