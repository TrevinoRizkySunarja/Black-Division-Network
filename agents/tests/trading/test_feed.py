"""Network guard and Kraken feed. No test touches the network: every request goes to an httpx.MockTransport."""

import json
from pathlib import Path

import httpx
import pytest

from blackdivision.departments.trading import netguard
from blackdivision.departments.trading.feed import PAIRS, FeedError, KrakenFeed, resample
from blackdivision.departments.trading.models import Candle, Quote
from blackdivision.departments.trading.netguard import BlockedHost, GuardedClient

FIXTURES = Path(__file__).parent / "fixtures"
RSS = "https://www.coindesk.com/arc/outboundfeeds/rss/"


def _fixture(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text())


def _guard(handler, feeds: list[str] | None = None) -> tuple[GuardedClient, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def record(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(record))
    return GuardedClient(client, extra_allowed=feeds or [RSS]), seen


def _ok(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json={"error": [], "result": {}})


async def test_guard_blocks_non_kraken_host():
    guard, seen = _guard(_ok)
    with pytest.raises(BlockedHost):
        await guard.get_json("https://example.com/0/public/OHLC")
    assert seen == []


async def test_guard_allows_public_ohlc():
    guard, seen = _guard(_ok)
    assert await guard.get_json("https://api.kraken.com/0/public/OHLC", params={"pair": "XBTEUR", "interval": 1}) == {"error": [], "result": {}}
    assert str(seen[0].url) == "https://api.kraken.com/0/public/OHLC?pair=XBTEUR&interval=1"
    assert seen[0].method == "GET"


async def test_guard_blocks_private_kraken_path():
    guard, seen = _guard(_ok)
    with pytest.raises(BlockedHost):
        await guard.get_json("https://api.kraken.com/0/private/AddOrder")
    assert seen == []


@pytest.mark.parametrize(
    "url",
    [
        "http://api.kraken.com/0/public/OHLC",  # not https
        "https://api.kraken.com.evil.test/0/public/OHLC",  # look-alike host
        "https://api.kraken.com@evil.test/0/public/OHLC",  # userinfo trick
        "https://api.kraken.com:8443/0/public/OHLC",  # other port
        "https://api.kraken.com/0/public/../private/AddOrder",  # path traversal
        "https://api.kraken.com/0/public%2F..%2Fprivate/AddOrder",  # encoded traversal
        "https://futures.kraken.com/0/public/OHLC",  # other Kraken host
        "https://www.coindesk.com/arc/outboundfeeds/rss/other",  # not the configured feed
    ],
)
async def test_guard_blocks_lookalikes(url):
    guard, seen = _guard(_ok)
    with pytest.raises(BlockedHost):
        await guard.get_json(url)
    assert seen == []


async def test_guard_allows_configured_rss():
    guard, seen = _guard(lambda r: httpx.Response(200, text="<rss></rss>"))
    assert await guard.get_text(RSS) == "<rss></rss>"
    assert len(seen) == 1


async def test_guard_does_not_follow_redirects():
    def redirect(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "https://evil.test/steal"})

    guard, seen = _guard(redirect)
    with pytest.raises(httpx.HTTPStatusError):
        await guard.get_json("https://api.kraken.com/0/public/Ticker")
    assert [r.url.host for r in seen] == ["api.kraken.com"]


def test_guard_only_reads():
    """Paper only: the guard has no way to send a body, so no order can ever leave this service."""
    public = {name for name in dir(GuardedClient) if not name.startswith("_")}
    assert public == {"allowed", "get_json", "get_text"}


def test_trading_code_has_no_private_endpoints_or_keys():
    package = Path(netguard.__file__).parent
    for source in package.rglob("*.py"):  # the lab, the Pilot and the jobs too
        text = source.read_text(encoding="utf-8").lower()
        for banned in ("/0/private", "addorder", "api-key", "api_key", "api-sign", "secret"):
            assert banned not in text, f"{source.name} mentions {banned}"


async def test_ohlc_parses_and_drops_unfinished_candle():
    guard, seen = _guard(lambda r: httpx.Response(200, json=_fixture("kraken_ohlc_xbteur.json")))
    candles = await KrakenFeed(guard).ohlc("BTC/EUR")
    assert candles == [
        Candle(1766400000, 90000.0, 90100.0, 89950.0, 90050.0, 1.5),
        Candle(1766400060, 90050.0, 90200.0, 90000.0, 90150.0, 2.0),
    ]
    assert seen[0].url.params["pair"] == "XBTEUR"
    assert seen[0].url.params["interval"] == "1"


async def test_quote_reads_best_bid_and_ask():
    guard, seen = _guard(lambda r: httpx.Response(200, json=_fixture("kraken_ticker_xbteur.json")))
    quote = await KrakenFeed(guard).quote("BTC/EUR")
    assert quote == Quote(bid=90129.9, ask=90130.1)
    assert quote.spread_rate == pytest.approx(0.2 / 90130.0)
    assert str(seen[0].url) == "https://api.kraken.com/0/public/Ticker?pair=XBTEUR"


async def test_feed_error_raises():
    guard, _ = _guard(lambda r: httpx.Response(200, json={"error": ["EGeneral:Too many requests"]}))
    with pytest.raises(FeedError):
        await KrakenFeed(guard).ohlc("ETH/EUR")


@pytest.mark.parametrize("body", [{"error": [], "result": {"last": 1}}, {"error": []}, {"error": [], "result": {"XETHZEUR": "x"}}])
async def test_feed_error_on_malformed_result(body):
    guard, _ = _guard(lambda r: httpx.Response(200, json=body))
    with pytest.raises(FeedError):
        await KrakenFeed(guard).ohlc("ETH/EUR")


async def test_feed_error_on_http_failure():
    guard, _ = _guard(lambda r: httpx.Response(503, text="down"))
    with pytest.raises(FeedError):
        await KrakenFeed(guard).quote("ETH/EUR")


def test_pairs_map_to_kraken_names():
    assert PAIRS == {"BTC/EUR": "XBTEUR", "ETH/EUR": "ETHEUR"}


async def test_unknown_pair_is_refused():
    guard, seen = _guard(_ok)
    with pytest.raises(FeedError):
        await KrakenFeed(guard).ohlc("DOGE/EUR")
    assert seen == []


def test_resample_1m_to_5m():
    base = 1766400000  # a multiple of 300
    ones = [
        Candle(base + 0, 10, 12, 9, 11, 1),
        Candle(base + 60, 11, 15, 10, 14, 2),
        Candle(base + 120, 14, 14, 7, 8, 3),
        Candle(base + 180, 8, 9, 8, 9, 4),
        Candle(base + 240, 9, 10, 8.5, 9.5, 5),
    ]
    assert resample(ones, 5) == [Candle(base, 10, 15, 7, 9.5, 15)]


def test_resample_drops_trailing_partial_bucket():
    base = 1766400000
    ones = [Candle(base + 60 * i, 1, 2, 0.5, 1.5, 1) for i in range(8)]  # one full bucket + 3 minutes
    out = resample(ones, 5)
    assert [c.ts for c in out] == [base]


def test_resample_aligns_to_clock_buckets():
    base = 1766400000
    ones = [Candle(base + 120 + 60 * i, 1, 2, 0.5, 1.5, 1) for i in range(8)]  # starts mid-bucket
    out = resample(ones, 5)
    assert [c.ts for c in out] == [base, base + 300]
    assert out[0].volume == 3  # only the minutes that exist in the first bucket


def test_trading_settings_defaults():
    from blackdivision.core.config import Settings

    s = Settings(_env_file=None, service_token="s")
    assert s.trading_enabled is False
    assert s.trading_fee_rate == 0.0025
    assert s.trading_pairs == ["BTC/EUR", "ETH/EUR"]
    assert s.trading_rss_feeds == ["https://www.coindesk.com/arc/outboundfeeds/rss/", "https://cointelegraph.com/rss"]
    assert s.trading_correlation == 0.8
    assert s.trading_backtest_spread == 0.0005


async def test_guard_stops_reading_a_body_that_is_too_large(monkeypatch):
    monkeypatch.setattr(netguard, "MAX_BYTES", 1000)
    sent = 0

    class Endless(httpx.AsyncByteStream):
        async def __aiter__(self):
            nonlocal sent
            for _ in range(1000):
                sent += 100
                yield b"x" * 100

    guard, _ = _guard(lambda request: httpx.Response(200, stream=Endless()))
    with pytest.raises(httpx.HTTPError):
        await guard.get_text(RSS)
    assert sent <= 1200


async def test_a_stock_token_stays_on_the_public_path_with_its_asset_class():
    rows = {"error": [], "result": {"AAPLxUSD": [[0, "1", "2", "1", "2", "0", "3", 1], [86400, "2", "2", "2", "2", "0", "1", 1]], "last": 0}}
    guard, seen = _guard(lambda r: httpx.Response(200, json=rows))
    assert len(await KrakenFeed(guard).ohlc("AAPLx/USD", 1440)) == 1
    url = seen[0].url
    assert (url.scheme, url.host, url.path, seen[0].method) == ("https", "api.kraken.com", "/0/public/OHLC", "GET")
    assert dict(url.params) == {"pair": "AAPLxUSD", "interval": "1440", "asset_class": "tokenized_asset"}
    with pytest.raises(BlockedHost):  # the parameter opens nothing else
        await guard.get_json("https://api.kraken.com/0/private/AddOrder", params={"asset_class": "tokenized_asset"})
    with pytest.raises(BlockedHost):
        await guard.get_json("https://example.com/0/public/OHLC", params={"asset_class": "tokenized_asset"})
