from datetime import UTC, datetime, timedelta
from email.utils import format_datetime

import httpx

from blackdivision.departments.trading.models import Candle
from blackdivision.departments.trading.news import TERMS, NewsWatch, matches_term, parse_rss

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=UTC)
FEED_A = "https://feed-a.test/rss"
FEED_B = "https://feed-b.test/rss"


def _rss(*items: tuple[str, datetime | None]) -> str:
    body = ""
    for i, (title, at) in enumerate(items):
        date = f"<pubDate>{format_datetime(at)}</pubDate>" if at else ""
        body += f"<item><title>{title}</title><link>https://news.test/{i}</link>{date}</item>"
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>{body}</channel></rss>'


class FakeGuard:
    def __init__(self, pages: dict[str, str | Exception]) -> None:
        self.pages = pages
        self.calls: list[str] = []

    async def get_text(self, url: str) -> str:
        self.calls.append(url)
        page = self.pages[url]
        if isinstance(page, Exception):
            raise page
        return page


def _calm(n: int = 130, end_ts: int | None = None) -> list[Candle]:
    end_ts = end_ts or int(NOW.timestamp()) - 60
    start = end_ts - (n - 1) * 60
    return [Candle(start + 60 * i, 100, 100.5 + 0.1 * (i % 3), 99.5, 100, 1) for i in range(n)]


async def _watch(*items, feeds=(FEED_A,)) -> NewsWatch:
    guard = FakeGuard({f: _rss(*items) for f in feeds})
    watch = NewsWatch(guard, list(feeds))
    await watch.poll(NOW)
    return watch


def test_terms_are_the_spec_list():
    assert TERMS == ("hack", "exploit", "SEC", "ETF", "liquidation", "halt", "outage", "ban", "bankrupt", "delist")


async def test_loud_on_term_within_hour():
    watch = await _watch(("Exchange hacked, withdrawals halted", NOW - timedelta(minutes=10)))
    assert watch.is_loud(NOW, _calm()) is True
    st = watch.state(NOW, _calm())
    assert st["state"] == "loud"
    assert st["headlines"][0]["title"] == "Exchange hacked, withdrawals halted"


async def test_quiet_after_hour():
    watch = await _watch(("SEC sues exchange", NOW - timedelta(minutes=61)))
    assert watch.is_loud(NOW, _calm()) is False
    watch = await _watch(("SEC sues exchange", NOW - timedelta(minutes=10)))
    assert watch.is_loud(NOW + timedelta(minutes=51), _calm()) is False


async def test_loud_on_range_spike():
    watch = await _watch()
    candles = _calm()
    last = candles[-1]
    candles[-1] = Candle(last.ts, 100, 104, 98, 101, 1)  # range 6 vs a median near 1.1
    assert watch.is_loud(NOW, candles) is True
    # the spike keeps the tape loud for the next hour, then it is quiet again
    later = candles + [Candle(last.ts + 60 * (i + 1), 101, 101.6, 100.5, 101, 1) for i in range(59)]
    assert watch.is_loud(NOW + timedelta(minutes=59), later) is True
    later += [Candle(later[-1].ts + 60 * (i + 1), 101, 101.6, 100.5, 101, 1) for i in range(3)]
    assert watch.is_loud(NOW + timedelta(minutes=62), later) is False


async def test_quiet_otherwise():
    watch = await _watch(("Bitcoin trades sideways", NOW - timedelta(minutes=5)), ("Second-quarter banking report", NOW))
    assert watch.is_loud(NOW, _calm()) is False
    st = watch.state(NOW, _calm())
    assert st["state"] == "quiet" and st["since"] == NOW.isoformat()


def test_terms_match_word_forms_not_substrings():
    for loud in ("SEC sues exchange", "Spot ETFs see inflows", "Trading halted", "Exchange hacked", "Token delisting",
                 "Country bans crypto", "Lender banned", "Firm files for bankruptcy", "Bridge exploited", "Long liquidations",
                 "Exchange outage"):
        assert matches_term(loud), loud
    for quiet in ("A second look at ETH", "Banking sector rallies", "Bank earnings", "secure custody", "Thou shalt not", "sec"):
        assert not matches_term(quiet), quiet


def test_rss_parse_ignores_bad_items():
    assert parse_rss("<rss><channel><item><title>broken") == []
    assert parse_rss("not xml at all") == []
    assert parse_rss('<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "aaaa">]><rss><channel><item><title>&a;</title></item></channel></rss>') == []
    xml = (
        "<rss><channel>"
        "<item><link>https://x.test/no-title</link></item>"
        "<item><title><![CDATA[<b>Bold</b> &amp; plain]]></title><link>https://x.test/1</link><pubDate>garbage</pubDate></item>"
        "</channel></rss>"
    )
    items = parse_rss(xml)
    assert len(items) == 1
    assert items[0]["title"] == "Bold & plain"
    assert items[0]["url"] == "https://x.test/1"
    assert items[0]["at"] is None  # unparseable date


async def test_poll_survives_a_failing_feed():
    guard = FakeGuard({FEED_A: httpx.ConnectError("down"), FEED_B: _rss(("Exchange outage", NOW - timedelta(minutes=1)))})
    watch = NewsWatch(guard, [FEED_A, FEED_B])
    await watch.poll(NOW)
    assert guard.calls == [FEED_A, FEED_B]
    assert watch.is_loud(NOW, _calm()) is True


async def test_headline_without_date_counts_from_first_sight():
    watch = await _watch(("Exchange outage", None))
    assert watch.is_loud(NOW + timedelta(minutes=59), _calm()) is True
    await watch.poll(NOW + timedelta(minutes=30))  # seen again: keeps its first-seen time
    assert watch.is_loud(NOW + timedelta(minutes=61), _calm()) is False


async def test_state_reports_since_and_last_five_headlines():
    items = [(f"Plain headline {i}", NOW - timedelta(minutes=i)) for i in range(8)]
    watch = await _watch(*items)
    st = watch.state(NOW, _calm())
    assert [h["title"] for h in st["headlines"]] == [f"Plain headline {i}" for i in range(5)]
    assert set(st["headlines"][0]) == {"title", "url", "at"}
    watch2 = await _watch(("ETF approved", NOW - timedelta(minutes=1)))
    assert watch2.state(NOW, _calm())["since"] == NOW.isoformat()
    assert watch2.state(NOW + timedelta(minutes=5), _calm())["since"] == NOW.isoformat()  # unchanged while loud
    assert watch2.state(NOW + timedelta(minutes=70), _calm())["since"] == (NOW + timedelta(minutes=70)).isoformat()


async def test_the_headline_that_made_it_loud_comes_first():
    """Laravel names the first headline as the reason in the activity feed."""
    calm = [(f"Plain headline {i}", NOW - timedelta(minutes=i)) for i in range(8)]
    watch = await _watch(*calm, ("Exchange hacked", NOW - timedelta(minutes=50)))
    titles = [h["title"] for h in watch.state(NOW, _calm())["headlines"]]
    assert titles == ["Exchange hacked", "Plain headline 0", "Plain headline 1", "Plain headline 2", "Plain headline 3"]


async def test_poll_reports_how_many_feeds_were_read():
    guard = FakeGuard({FEED_A: httpx.ConnectError("down"), FEED_B: _rss(("Calm", NOW))})
    assert await NewsWatch(guard, [FEED_A, FEED_B]).poll(NOW) == 1
    assert await NewsWatch(guard, [FEED_A]).poll(NOW) == 0


async def test_state_names_the_real_cause_of_loud_news():
    calm, spike = _calm(), _calm()
    spike[-1] = Candle(spike[-1].ts, 100, 104, 98, 101, 1)
    unrelated = await _watch(("Banks go post-quantum", NOW))
    assert unrelated.state(NOW, spike)["reason"] == "Koerssprong op BTC/EUR"
    assert (await _watch(("Exchange hack drains wallet", NOW))).state(NOW, spike)["reason"] == "Exchange hack drains wallet"
    assert unrelated.state(NOW, calm)["reason"] is None


async def test_a_price_jump_can_have_its_own_shorter_window():
    """A headline keeps the tape loud for an hour; a price jump for `spike_window`."""
    watch = NewsWatch(FakeGuard({}), [], spike=5.0, spike_window=timedelta(minutes=15))
    candles = _calm()
    last = candles[-1]
    candles[-1] = Candle(last.ts, 100, 104, 98, 101, 1)  # range 6 vs a median near 1.1: above 5x
    later = candles + [Candle(last.ts + 60 * (i + 1), 101, 101.6, 100.5, 101, 1) for i in range(20)]
    assert watch.is_loud(NOW, candles) is True
    assert watch.is_loud(NOW + timedelta(minutes=13), later[:-7]) is True
    assert watch.is_loud(NOW + timedelta(minutes=16), later) is False


async def test_a_jump_below_the_factor_stays_quiet():
    candles = _calm()
    last = candles[-1]
    candles[-1] = Candle(last.ts, 100, 102.2, 97.8, 101, 1)  # 4x the median
    assert NewsWatch(FakeGuard({}), [], spike=3.0).is_loud(NOW, candles) is True
    assert NewsWatch(FakeGuard({}), [], spike=5.0).is_loud(NOW, candles) is False


async def test_headline_window_is_not_shortened_by_the_spike_window():
    watch = NewsWatch(FakeGuard({FEED_A: _rss(("Exchange hacked", NOW))}), [FEED_A], spike_window=timedelta(minutes=15))
    await watch.poll(NOW)
    assert watch.is_loud(NOW + timedelta(minutes=59), _calm()) is True


def test_a_hostile_title_cannot_hold_up_the_service():
    import time

    started = time.perf_counter()
    items = parse_rss("<rss><channel><item><title>" + "&lt;" * 200_000 + "</title></item></channel></rss>")
    assert time.perf_counter() - started < 0.3
    assert len(items) == 1 and len(items[0]["title"]) <= 300
