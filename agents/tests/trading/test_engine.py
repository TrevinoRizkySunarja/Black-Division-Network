"""The Desk engine against a fake ledger and a fake feed. Deterministic, no network, fixed clock."""

from datetime import UTC, datetime, timedelta

import pytest

from blackdivision.core.config import Settings
from blackdivision.core.laravel import PositionRejected
from blackdivision.departments.trading.desk_state import next_day_start
from blackdivision.departments.trading.engine import Desk, TickResult
from blackdivision.departments.trading.feed import FeedError
from blackdivision.departments.trading.models import Candle, Quote
from blackdivision.departments.trading.news import NewsWatch
from blackdivision.departments.trading.scalper import COST_NOTE

from .fakes import FakeFeed, FakeLedger, at
from .helpers import candles_from_closes, cut_at_cross, expand_to_minutes, flat_minutes, zigzag_v

SETTINGS = Settings(_env_file=None, service_token="s")
FEE = SETTINGS.trading_fee_rate
ETH_Q = Quote(bid=1999.5, ask=2000.5)


def btc_cross() -> list[Candle]:
    """1-minute BTC candles whose last finished 5-minute candle is an EMA20/50 cross up with RSI ~57."""
    return expand_to_minutes(candles_from_closes(cut_at_cross(zigzag_v())))


def market(btc: list[Candle] | None = None, eth_last: tuple | None = None) -> tuple[FakeFeed, datetime]:
    btc = btc or btc_cross()
    eth = flat_minutes(len(btc), 2000.0, btc[-1].ts)  # every ETH candle spans 1999.5 .. 2000.5
    if eth_last is not None:
        eth[-1] = Candle(eth[-1].ts, *eth_last)
    last = btc[-1].close
    feed = FakeFeed({"BTC/EUR": btc, "ETH/EUR": eth}, {"BTC/EUR": Quote(bid=last - 0.01, ask=last + 0.01), "ETH/EUR": ETH_Q})
    return feed, at(btc[-1].ts + 65)


def desk(ledger: FakeLedger, feed: FakeFeed, now: datetime | list[datetime]) -> Desk:
    clock = (lambda: now) if isinstance(now, datetime) else (lambda it=iter(now): next(it))
    return Desk(ledger, feed, NewsWatch(None, []), SETTINGS, clock=clock)


def only(**on: bool) -> dict[str, bool]:
    base = {"entry": True, "scalper": False, "hedge": False, "risk": True, "exit": True, "news": True}
    return {**base, **on}


async def test_tick_order_risk_before_entry():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.add(1, "ETH/EUR", "long", 1.0, 2000.0, 1999.6)  # the last ETH low (1999.5) touches this stop
    result = await desk(ledger, feed, now).tick()
    kinds = [c[0] for c in ledger.calls if c[0] in ("close", "open")]
    assert kinds == ["close", "open"]
    close, open_ = ledger.of("close")[0], ledger.of("open")[0]
    assert close[1] == 1 and close[5] == "risk" and close[2] == 1999.6
    assert open_[1:4] == ("entry", "BTC/EUR", "long")
    ask = feed.quotes["BTC/EUR"].ask
    assert open_[4] == ask  # bought at the ask
    assert open_[5] == pytest.approx(ask * open_[6] * FEE)  # fee on the notional
    assert isinstance(result, TickResult) and (result.opened, result.closed) == (1, 1)


async def test_position_closed_once_per_tick():
    feed, now = market(eth_last=(2000.0, 2000.5, 1950.0, 2000.0, 1.0))  # a wick through the stop
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 1970.0, 1960.0)  # stop touched by the wick, and +3R at the mark
    result = await desk(ledger, feed, now).tick()
    closes = ledger.of("close")
    assert len(closes) == 1
    assert closes[0][1] == 1 and closes[0][5] == "risk" and closes[0][4] == "stop geraakt"
    assert result.closed == 1


async def test_disabled_agent_positions_still_protected():
    feed, now = market(eth_last=(2000.0, 2010.0, 1990.0, 2000.0, 1.0))
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 2000.0, 1995.0)  # stop touched -> Risk
    ledger.add(2, "ETH/EUR", "long", 0.5, 1900.0, 1850.0)  # +2R at the mark -> Exit
    ledger.add(3, "ETH/EUR", "long", 0.5, 1960.0, 1930.0)  # +1.3R -> stop to break-even
    result = await desk(ledger, feed, now).tick()
    closes = {c[1]: (c[5], c[2], c[3]) for c in ledger.of("close")}
    assert closes[1] == ("risk", 1995.0, pytest.approx(1995.0 * 0.5 * FEE))
    assert closes[2] == ("exit", ETH_Q.bid, pytest.approx(ETH_Q.bid * 0.5 * FEE))  # a long closes at the bid
    assert [(m[1], m[2]) for m in ledger.of("move")] == [(3, 1960.0)]
    assert not [o for o in ledger.of("open") if o[1] == "entry"]  # the BTC cross is there, but Entry is off
    assert any("entry" in s for s in result.skipped)


async def test_agent_missing_from_registry_counts_as_off():
    feed, now = market()
    ledger = FakeLedger(enabled={})
    await desk(ledger, feed, now).tick()
    assert ledger.of("open") == []


async def test_stale_feed_blocks_entries_not_stops():
    btc = btc_cross()
    last = btc[-1].close
    feed, _ = market(btc)
    now = at(btc[-1].ts + 65 + 600)  # the newest BTC candle is 11 minutes old
    feed.candles["ETH/EUR"] = flat_minutes(30, 2000.0, int(now.timestamp()) - 65)
    ledger = FakeLedger(enabled=only())
    ledger.add(1, "BTC/EUR", "long", 1.0, last + 1.0, last, opened_at=at(btc[-1].ts + 70).isoformat())  # the fresh quote (bid last-0.01) is through the stop
    result = await desk(ledger, feed, now).tick()
    assert ledger.of("open") == []
    assert [(c[1], c[2], c[4], c[5]) for c in ledger.of("close")] == [(1, last - 0.01, "stop geraakt (laatste koers)", "risk")]
    assert any("BTC/EUR" in s for s in result.skipped)
    assert len(ledger.events_of("trading.feed_error")) == 1


async def test_feed_error_logged_once():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, now)
    feed.failing = {"BTC/EUR"}
    await d.tick()
    await d.tick()
    assert len(ledger.events_of("trading.feed_error")) == 1
    event = ledger.events_of("trading.feed_error")[0]
    assert event["agent"] == "risk" and event["payload"]["pair"] == "BTC/EUR"
    feed.failing = set()
    await d.tick()  # recovered: no new event
    assert len(ledger.events_of("trading.feed_error")) == 1
    feed.failing = {"BTC/EUR"}
    await d.tick()  # a new outage is logged again
    assert len(ledger.events_of("trading.feed_error")) == 2


async def test_failed_pair_keeps_stops_on_the_last_quote():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, now)
    await d.tick()  # sees the ETH quote once
    feed.failing = {"ETH/EUR"}
    ledger.add(5, "ETH/EUR", "long", 0.5, 2001.0, 1999.6)  # the last bid (1999.5) is through it
    await d.tick()
    assert [(c[1], c[2], c[5]) for c in ledger.of("close")] == [(5, ETH_Q.bid, "risk")]


async def test_conflict_reloads_state():
    feed, now = market(eth_last=(2000.0, 2000.5, 1990.0, 2000.0, 1.0))
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(7, "ETH/EUR", "long", 0.5, 2000.0, 1995.0)
    ledger.conflict_ids = {7}  # a reset closed it between our read and our close
    result = await desk(ledger, feed, now).tick()
    assert ledger.state_calls >= 2  # read again after the 409
    assert result.closed == 0
    assert ledger.snapshots  # the tick carried on to the end


async def test_rejected_open_reloads_and_carries_on():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.reject_opens = True
    result = await desk(ledger, feed, now).tick()
    assert result.opened == 0 and ledger.state_calls >= 2 and ledger.snapshots
    assert any("geweigerd" in s for s in result.skipped)


async def test_halt_posted_when_daily_loss_hit():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.add(1, "ETH/EUR", "long", 2.0, 2200.0, 1500.0)  # -400 at the 2000 mark: equity 9600, -4% today
    d = desk(ledger, feed, now)
    await d.tick()
    halts = ledger.of("halt")
    assert len(halts) == 1
    assert halts[0][1] == next_day_start(now) and halts[0][3] == "risk"
    assert ledger.of("open") == []
    await d.tick()
    assert len(ledger.of("halt")) == 1  # already halted: not posted twice


async def test_no_halt_below_the_limit():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 1.0, 2200.0, 1500.0)  # -200: 2%
    await desk(ledger, feed, now).tick()
    assert ledger.of("halt") == []


async def test_equity_point_every_five_minutes():
    start = datetime(2026, 12, 22, 10, 0, 5, tzinfo=UTC)
    ticks = [start + timedelta(minutes=i) for i in range(11)]  # 10:00:05 .. 10:10:05
    feed, _ = market()
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, ticks)
    for _ in ticks:
        await d.tick()
    assert len(ledger.equity_points) == 3  # the 10:00, 10:05 and 10:10 buckets
    assert ledger.equity_points[0] == pytest.approx(10000.0)


async def test_snapshot_posted_each_tick():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, now)
    await d.tick()
    await d.tick()
    assert len(ledger.snapshots) == 2
    snap = ledger.snapshots[-1]
    btc = feed.quotes["BTC/EUR"]
    assert snap["marks"] == {"BTC/EUR": pytest.approx(btc.mid), "ETH/EUR": pytest.approx(ETH_Q.mid)}
    assert snap["news"]["state"] == "quiet" and snap["news"]["headlines"] == []
    assert set(snap["risk"]) == {"daily_loss_used", "exposure"}
    assert ledger.calls[-1] == ("snapshot",)  # the last thing a tick does


async def test_engine_posts_no_events_laravel_already_logs():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.add(1, "ETH/EUR", "long", 1.0, 2000.0, 1999.6)
    await desk(ledger, feed, now).tick()
    assert ledger.of("close") and ledger.of("open")
    assert ledger.events == []  # opens, closes, halts and news changes are logged by Laravel itself


async def test_same_5m_signal_opens_once():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    d = desk(ledger, feed, now)
    await d.tick()
    await d.tick()
    assert len([o for o in ledger.of("open") if o[1] == "entry"]) == 1


async def test_entry_is_trimmed_to_the_exposure_cap():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    await desk(ledger, feed, now).tick()
    open_ = ledger.of("open")[0]
    assert open_[4] * open_[6] <= 5000.0 + 1e-6  # notional within 50% of equity


async def test_hedge_follows_a_large_entry_on_the_other_pair():
    feed, now = market()
    ledger = FakeLedger(enabled=only(hedge=True))
    await desk(ledger, feed, now).tick()
    opens = ledger.of("open")
    assert [(o[1], o[2], o[3]) for o in opens] == [("entry", "BTC/EUR", "long"), ("hedge", "ETH/EUR", "short")]
    assert opens[1][4] == ETH_Q.bid  # a short opens at the bid


def scalper_dip() -> list[Candle]:
    """A slow 1-minute uptrend (5-minute EMA50 rising) whose last close dips below the lower Bollinger band.

    The wicks are wide enough that the dip is no range spike, so the tape stays quiet.
    """
    closes = [100 + 0.01 * i + 0.03 * (-1) ** i for i in range(300)]
    closes[-1] = closes[-2] - 0.6
    return candles_from_closes(closes, step=60, start=1766400000, wick=0.15)


async def test_scalper_cost_note_logged_at_most_hourly():
    dip = scalper_dip()
    feed, now = market(dip)
    feed.quotes["BTC/EUR"] = Quote(bid=dip[-1].close - 0.01, ask=dip[-1].close + 0.01)
    ledger = FakeLedger(enabled=only(entry=False, scalper=True))
    clock = [now, now + timedelta(minutes=30), now + timedelta(minutes=61)]
    d = desk(ledger, feed, clock)
    result = await d.tick()
    notes = ledger.events_of("trading.scalper_blocked")
    assert len(notes) == 1 and notes[0]["agent"] == "scalper" and COST_NOTE in notes[0]["summary"]
    assert result.opened == 0
    for later in clock[1:]:  # the same dip, seen again later (feed stale by then, so a fresh bar is faked)
        feed.candles["BTC/EUR"] = [Candle(c.ts + int((later - now).total_seconds()), c.open, c.high, c.low, c.close, c.volume) for c in dip]
        feed.candles["ETH/EUR"] = flat_minutes(300, 2000.0, feed.candles["BTC/EUR"][-1].ts)
        await d.tick()
    assert len(ledger.events_of("trading.scalper_blocked")) == 2  # not at +30 min, again after an hour


# --- the gaps between ticks: a stop that was touched while nobody looked still counts ---------------


async def test_stop_touched_in_a_missed_minute_still_closes_at_the_stop():
    feed, now = market()
    eth = feed.candles["ETH/EUR"]
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 2000.0, 1990.0)
    d = desk(ledger, feed, [now, now + timedelta(minutes=5)])
    await d.tick()
    assert ledger.of("close") == []
    later = [Candle(eth[-1].ts + 60 * k, 2000.0, 2000.5, 1999.5, 2000.0, 1.0) for k in range(1, 6)]
    later[1] = Candle(later[1].ts, 2000.0, 2000.5, 1980.0, 2000.0, 1.0)  # two backed-off minutes later: recovered
    feed.candles["ETH/EUR"] = eth + later
    await d.tick()
    assert [(c[1], c[2], c[5]) for c in ledger.of("close")] == [(1, 1990.0, "risk")]


async def test_candles_from_before_the_open_do_not_trigger_a_stop():
    feed, now = market()
    eth = feed.candles["ETH/EUR"]
    eth[-5] = Candle(eth[-5].ts, 2000.0, 2000.5, 1900.0, 2000.0, 1.0)
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 2000.0, 1990.0, opened_at=at(eth[-4].ts + 5).isoformat())
    await desk(ledger, feed, now).tick()
    assert ledger.of("close") == []


async def test_restart_checks_a_moved_stop_only_from_the_move_and_keeps_r():
    feed, now = market()
    eth = feed.candles["ETH/EUR"]  # lows of 1999.5: under the moved stop, before the move
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 1999.0, 1999.0)
    ledger.add(2, "ETH/EUR", "long", 0.5, 1990.0, 1990.0)
    eth[-9] = Candle(eth[-9].ts, 2000.0, 2000.5, 1980.0, 2000.0, 1.0)
    moved = at(eth[-5].ts + 5)
    ledger.history = {1: {"initial_stop": 1990.0, "moved_at": moved}, 2: {"initial_stop": 1986.0, "moved_at": moved}}
    await desk(ledger, feed, now).tick()
    # 1 stays open (+0.1R); 2 is at +2.5R of its original risk, so Exit still takes profit after a restart
    assert [(c[1], c[5]) for c in ledger.of("close")] == [(2, "exit")]


async def test_long_outage_is_covered_with_wider_candles():
    feed, now = market()
    first = feed.candles["ETH/EUR"][0].ts
    asked: list[int] = []
    one_minute = feed.ohlc

    async def ohlc(pair: str, interval: int = 1) -> list[Candle]:
        asked.append(interval)
        if interval == 1:
            return await one_minute(pair)
        return [Candle(first - 7200, 2000.0, 2001.0, 1950.0, 2000.0, 1.0), Candle(first - 3600, 2000.0, 2001.0, 1999.0, 2000.0, 1.0)]

    feed.ohlc = ohlc
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 2000.0, 1990.0, opened_at=at(first - 7000).isoformat())
    await desk(ledger, feed, now).tick()
    assert [(c[1], c[2], c[5]) for c in ledger.of("close")] == [(1, 1990.0, "risk")]
    assert max(asked) > 1


async def test_no_profit_is_taken_on_an_old_quote():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, now)
    await d.tick()  # sees the quotes once
    feed.failing = {"ETH/EUR"}
    ledger.add(1, "ETH/EUR", "long", 0.5, 1900.0, 1850.0)  # +2R, but only at the last known price
    await d.tick()
    assert ledger.of("close") == []
    feed.failing = set()
    await d.tick()
    assert [(c[1], c[5]) for c in ledger.of("close")] == [(1, "exit")]


async def test_missing_quote_blocks_entries():
    feed, now = market()
    feed.failing_quotes = {"BTC/EUR"}
    ledger = FakeLedger(enabled=only())
    await desk(ledger, feed, now).tick()
    assert ledger.of("open") == []


@pytest.mark.parametrize("agent", ["risk", "news"])
async def test_no_entries_without_the_safety_agents(agent):
    feed, now = market()
    ledger = FakeLedger(enabled=only(**{agent: False}))
    ledger.add(1, "ETH/EUR", "long", 1.0, 2000.0, 1999.6)
    await desk(ledger, feed, now).tick()
    assert ledger.of("open") == [] and len(ledger.of("close")) == 1  # protection always runs


async def test_loud_news_blocks_entries():
    class Guard:
        async def get_text(self, url: str) -> str:
            return "<rss><channel><item><title>Exchange hacked</title></item></channel></rss>"

    feed, now = market()
    ledger = FakeLedger(enabled=only())
    await Desk(ledger, feed, NewsWatch(Guard(), ["https://feed.test/rss"]), SETTINGS, clock=lambda: now).tick()
    assert ledger.of("open") == [] and ledger.snapshots[-1]["news"]["state"] == "loud"


async def test_switched_off_hedge_agent_still_closes_its_hedge():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False, hedge=False))
    ledger.add(1, "ETH/EUR", "short", 1.0, 2000.0, 2050.0, agent="hedge")  # nothing left to hedge
    await desk(ledger, feed, now).tick()
    assert [(c[1], c[2], c[5]) for c in ledger.of("close")] == [(1, ETH_Q.ask, "hedge")]


async def test_restart_does_not_repeat_the_entry_of_this_candle():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.opened_at = now.isoformat()
    await desk(ledger, feed, now).tick()
    await desk(ledger, feed, now + timedelta(seconds=20)).tick()  # a new process
    assert len(ledger.of("open")) == 1


async def test_failing_snapshot_does_not_fail_the_tick():
    import httpx

    feed, now = market()
    ledger = FakeLedger(enabled=only())

    async def broken(*_, **__):
        raise httpx.ConnectError("down")

    ledger.post_snapshot = broken
    result = await desk(ledger, feed, now).tick()
    assert result.opened == 1 and any("snapshot" in s for s in result.skipped)


async def test_dead_news_feeds_are_logged_locally_not_as_an_event(caplog):
    import httpx

    class DeadGuard:
        async def get_text(self, url: str) -> str:
            raise httpx.ConnectError("down")

    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    clock = iter([now, now + timedelta(minutes=6)])
    d = Desk(ledger, feed, NewsWatch(DeadGuard(), ["https://feed.test/rss"]), SETTINGS, clock=lambda: next(clock))
    first = await d.tick()
    await d.tick()
    assert any("nieuwsfeed" in s for s in first.skipped)
    assert len([r for r in caplog.records if "no news feed" in r.message]) == 1
    assert [e for e in ledger.events if e["type"] != "trading.feed_error"] == []


async def test_only_the_two_events_laravel_does_not_log_are_posted():
    """Open, close, stop move, halt and loud/quiet are logged by Laravel; posting them too would count double."""

    class Guard:
        async def get_text(self, url: str) -> str:
            return "<rss><channel><item><title>Exchange hacked</title></item></channel></rss>"

    seen = set()
    for loud in (False, True):
        feed, now = market(eth_last=(2000.0, 2010.0, 1990.0, 2000.0, 1.0))
        ledger = FakeLedger(enabled=only(hedge=True, scalper=True))
        ledger.add(1, "ETH/EUR", "long", 0.5, 2000.0, 1995.0)  # stop
        ledger.add(2, "ETH/EUR", "long", 0.5, 1960.0, 1930.0)  # break-even
        if loud:
            ledger.add(3, "ETH/EUR", "long", 2.0, 2200.0, 1500.0)  # daily loss: halt
        news = NewsWatch(Guard(), ["https://feed.test/rss"]) if loud else NewsWatch(None, [])
        d = Desk(ledger, feed, news, SETTINGS, clock=lambda now=now: now)
        await d.tick()
        feed.failing = {"ETH/EUR"}
        await d.tick()
        seen |= {c[0] for c in ledger.calls}
        assert {e["type"] for e in ledger.events} <= {"trading.feed_error", "trading.scalper_blocked"}
    assert {"open", "close", "move", "halt", "snapshot"} <= seen  # every kind of write really happened


@pytest.mark.parametrize(("side", "entry", "stop"), [("long", 1960.0, 1930.0), ("short", 2040.0, 2070.0)])
async def test_stops_only_ever_tighten(side, entry, stop):
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", side, 0.5, entry, stop)
    d = desk(ledger, feed, now)
    first = await d.tick()
    second = await d.tick()
    assert [(m[1], m[2]) for m in ledger.of("move")] == [(1, entry)]  # once, to the entry price
    assert not any("geweigerd" in s for s in first.skipped + second.skipped)


async def test_rejected_stop_move_does_not_fail_the_tick():
    feed, now = market()
    ledger = FakeLedger(enabled=only())
    ledger.add(1, "ETH/EUR", "long", 0.5, 1960.0, 1930.0)

    async def refuse(*_, **__):
        raise PositionRejected("a stop may only move towards the price")

    ledger.move_stop = refuse
    result = await desk(ledger, feed, now).tick()
    assert result.moved == 0 and result.opened == 1 and ledger.snapshots
    assert any("#1" in s and "geweigerd" in s for s in result.skipped)


async def test_day_start_equity_comes_from_laravel():
    """Also right after a reset, when Laravel answers with the starting equity."""
    feed, now = market()
    ledger = FakeLedger(cash=9600.0, day_start=9600.0, enabled=only(entry=False))
    d = desk(ledger, feed, now)
    await d.tick()
    assert ledger.of("halt") == [] and ledger.snapshots[-1]["risk"]["daily_loss_used"] == 0.0
    ledger.cash = ledger.day_start = 10000.0  # reset between two ticks
    await d.tick()
    assert ledger.of("halt") == [] and ledger.snapshots[-1]["risk"]["daily_loss_used"] == 0.0


async def test_unknown_history_blocks_profit_taking_but_not_the_other_positions():
    """Away for longer than the 1-minute history and the wider candles fail: the stop may have been hit."""
    feed, now = market(eth_last=(2000.0, 2000.5, 1990.0, 2000.0, 1.0))
    first = feed.candles["ETH/EUR"][0].ts
    one_minute = feed.ohlc
    down = True

    async def ohlc(pair: str, interval: int = 1) -> list[Candle]:
        if interval > 1 and down:
            raise FeedError("EService:Busy")
        return await one_minute(pair)

    feed.ohlc = ohlc
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 1900.0, 1850.0, opened_at=at(first - 7000).isoformat())  # +2R now
    ledger.add(2, "ETH/EUR", "long", 0.5, 2000.0, 1995.0, opened_at=at(first).isoformat())
    d = desk(ledger, feed, now)
    result = await d.tick()
    assert [(c[1], c[5]) for c in ledger.of("close")] == [(2, "risk")]
    assert any("#1" in s for s in result.skipped)
    down = False
    await d.tick()  # the history is there and clean: now Exit may close it
    assert [(c[1], c[5]) for c in ledger.of("close")] == [(2, "risk"), (1, "exit")]


async def test_no_profit_is_taken_while_the_candles_are_missing():
    feed, now = market()
    one_minute = feed.ohlc
    down = True

    async def ohlc(pair: str, interval: int = 1) -> list[Candle]:
        if down and pair == "ETH/EUR":
            raise FeedError("EService:Busy")
        return await one_minute(pair)

    feed.ohlc = ohlc
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 1900.0, 1850.0)
    d = desk(ledger, feed, now)
    await d.tick()  # fresh quote at +2R, but nobody knows whether the stop was touched
    assert ledger.of("close") == []
    down = False
    await d.tick()
    assert [(c[1], c[5]) for c in ledger.of("close")] == [(1, "exit")]


# --- a missing minute may never make the result look better ---------------------------------------


@pytest.mark.parametrize("missing", ["lagging", "failed"])
async def test_no_break_even_while_a_minute_is_missing(missing):
    """The price is at +1R now, but the last minute is unknown and crashed through the original stop."""
    feed, now = market()
    eth = feed.candles["ETH/EUR"]
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 1.0, 1990.0, 1980.0)
    later = now + timedelta(minutes=1)
    d = desk(ledger, feed, [now - timedelta(seconds=1), later, later + timedelta(minutes=1)])
    feed.quotes["ETH/EUR"] = Quote(bid=1994.5, ask=1995.5)
    await d.tick()
    feed.quotes["ETH/EUR"] = ETH_Q  # +1R, one minute later
    if missing == "failed":
        feed.failing_candles = {"ETH/EUR"}
    await d.tick()  # Kraken does not show the crashed minute yet
    assert ledger.of("move") == []
    feed.failing_candles = set()
    crash = Candle(eth[-1].ts + 60, 1995.0, 2000.0, 1960.0, 2000.0, 1.0)
    feed.candles["ETH/EUR"] = eth + [crash, Candle(crash.ts + 60, 2000.0, 2000.5, 1999.5, 2000.0, 1.0)]
    await d.tick()
    assert [(c[1], c[2]) for c in ledger.of("close")] == [(1, 1980.0)]


async def test_no_profit_is_taken_while_the_last_minute_is_missing():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False))
    ledger.add(1, "ETH/EUR", "long", 0.5, 1900.0, 1850.0)  # +2R at the mark
    await desk(ledger, feed, now + timedelta(minutes=1)).tick()
    assert ledger.of("close") == []


async def test_snapshot_says_how_old_its_oldest_price_is():
    feed, now = market()
    clock = [now, now + timedelta(minutes=1)]
    ledger = FakeLedger(enabled=only(entry=False))
    d = desk(ledger, feed, clock)
    await d.tick()
    assert ledger.snapshots[-1]["marks_at"] == now
    feed.failing = {"ETH/EUR"}
    await d.tick()  # BTC is fresh, ETH still shows the price of a minute ago
    assert ledger.snapshots[-1]["marks_at"] == now


# --- rules that must not break unnoticed ------------------------------------------------------------


class HackedGuard:
    async def get_text(self, url: str) -> str:
        return "<rss><channel><item><title>Exchange hacked</title></item></channel></rss>"


@pytest.mark.parametrize("why", ["loud", "halted"])
async def test_no_new_hedge_while_risk_says_stop(why):
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False, hedge=True))
    ledger.add(1, "BTC/EUR", "long", 45.0, feed.quotes["BTC/EUR"].mid, 1.0)  # far above the hedge trigger
    ledger.halted = why == "halted"
    news = NewsWatch(HackedGuard(), ["https://feed.test/rss"]) if why == "loud" else NewsWatch(None, [])
    await Desk(ledger, feed, news, SETTINGS, clock=lambda: now).tick()
    assert ledger.of("open") == []


async def test_the_same_position_is_hedged_when_risk_allows_it():
    feed, now = market()
    ledger = FakeLedger(enabled=only(entry=False, hedge=True))
    ledger.add(1, "BTC/EUR", "long", 45.0, feed.quotes["BTC/EUR"].mid, 1.0)
    await desk(ledger, feed, now).tick()
    assert [o[1] for o in ledger.of("open")] == ["hedge"]


async def test_hedge_and_risk_use_the_correlation_from_the_settings():
    d = Desk(FakeLedger(), FakeFeed({}, {}), NewsWatch(None, []), SETTINGS.model_copy(update={"trading_correlation": 0.55}))
    assert (d.hedge.correlation, d.risk.correlation) == (0.55, 0.55)


async def test_every_opened_scalp_counts_for_the_hour():
    feed, now = market(scalper_dip())
    ledger = FakeLedger(enabled=only(entry=False, scalper=True))
    free = SETTINGS.model_copy(update={"trading_fee_rate": 0.0})
    d = Desk(ledger, feed, NewsWatch(None, []), free, clock=lambda: now)
    seen = []
    propose = d.scalper.propose
    d.scalper.propose = lambda *a: (seen.append(a[6]), propose(*a))[1]
    result = await d.tick()
    assert result.opened == 1
    ledger.positions.clear()  # already closed again: only the desk's own count is left
    d._scalp_bar.clear()
    await d.tick()
    assert seen[0] == 0 and seen[-1] >= 1


async def test_prices_are_read_again_after_a_news_round():
    class SlowGuard:
        async def get_text(self, url: str) -> str:
            last = feed.quotes["BTC/EUR"].ask
            feed.quotes["BTC/EUR"] = Quote(bid=last + 0.03, ask=last + 0.05)  # the market moved meanwhile
            return "<rss><channel><item><title>Calm day</title></item></channel></rss>"

    feed, now = market()
    ledger = FakeLedger(enabled=only())
    await Desk(ledger, feed, NewsWatch(SlowGuard(), ["https://feed.test/rss"]), SETTINGS, clock=lambda: now).tick()
    assert ledger.of("open")[0][4] == feed.quotes["BTC/EUR"].ask


@pytest.mark.parametrize("reset_at", [None, "2026-12-22T09:00:00Z"])
async def test_a_halt_names_the_reset_it_was_decided_on(reset_at):
    """The account can be reset halfway a tick; Laravel then ignores a halt that belongs to the old account."""

    class ResetMidway(FakeLedger):
        async def close_position(self, *args, **kwargs):
            await super().close_position(*args, **kwargs)
            self.reset_at = "2026-12-22T10:00:00Z"

    feed, now = market()
    ledger = ResetMidway(cash=9600.0, enabled=only(entry=False))
    ledger.reset_at = reset_at
    ledger.add(1, "ETH/EUR", "long", 0.1, 2000.0, 1999.6)  # its stop is hit in this tick
    await desk(ledger, feed, now).tick()
    assert len(ledger.of("halt")) == 1 and ledger.halt_reset_at == reset_at
