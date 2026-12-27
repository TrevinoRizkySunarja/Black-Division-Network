"""Public Kraken market data: 1-minute OHLC candles and the best bid/ask. No account, no key.

Every request goes through the GuardedClient, so only https://api.kraken.com/0/public/ is reachable.
"""

import httpx

from .models import Candle, Quote
from .netguard import GuardedClient

KRAKEN = "https://api.kraken.com/0/public/"
PAIRS = {"BTC/EUR": "XBTEUR", "ETH/EUR": "ETHEUR"}
# Tokens that follow a share or an index fund. Not shares: no vote, no dividend, thin trade outside US hours, in dollars.
STOCK_TOKENS = {"AAPLx/USD": "AAPLxUSD", "NVDAx/USD": "NVDAxUSD", "TSLAx/USD": "TSLAxUSD", "SPYx/USD": "SPYxUSD", "QQQx/USD": "QQQxUSD"}
MARKETS = (*PAIRS, *STOCK_TOKENS)


class FeedError(Exception):
    """Kraken returned an error, a malformed body, or could not be reached."""


def _result(body: dict) -> dict:
    if body.get("error"):
        raise FeedError("; ".join(map(str, body["error"])))
    result = body.get("result")
    if not isinstance(result, dict):
        raise FeedError("no result in Kraken reply")
    data = {k: v for k, v in result.items() if k != "last"}
    if len(data) != 1:
        raise FeedError("expected one pair in Kraken reply")
    return next(iter(data.values()))


class KrakenFeed:
    def __init__(self, guard: GuardedClient) -> None:
        self._guard = guard

    @staticmethod
    def _pair(pair: str) -> dict[str, str]:
        """The query of a market. Kraken keeps the stock tokens in their own asset class, on the same public path."""
        if pair in PAIRS:
            return {"pair": PAIRS[pair]}
        if pair in STOCK_TOKENS:
            return {"pair": STOCK_TOKENS[pair], "asset_class": "tokenized_asset"}
        raise FeedError(f"pair {pair} is not traded")

    async def _get(self, endpoint: str, params: dict) -> dict:
        try:
            return await self._guard.get_json(f"{KRAKEN}{endpoint}", params=params)
        except (httpx.HTTPError, ValueError) as exc:  # ValueError: body was not JSON
            raise FeedError(f"Kraken {endpoint}: {exc}") from exc

    async def ohlc(self, pair: str, interval: int = 1) -> list[Candle]:
        """Finished candles, oldest first (Kraken returns up to 720). The last, unfinished one is dropped."""
        rows = _result(await self._get("OHLC", {**self._pair(pair), "interval": interval}))
        if not isinstance(rows, list):
            raise FeedError("OHLC rows are not a list")
        try:
            candles = [Candle(int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[6])) for r in rows]
        except (TypeError, ValueError, IndexError) as exc:
            raise FeedError(f"malformed OHLC row: {exc}") from exc
        return candles[:-1]

    async def quote(self, pair: str) -> Quote:
        ticker = _result(await self._get("Ticker", self._pair(pair)))
        try:
            quote = Quote(bid=float(ticker["b"][0]), ask=float(ticker["a"][0]))
        except (TypeError, ValueError, KeyError, IndexError) as exc:
            raise FeedError(f"malformed Ticker: {exc}") from exc
        if not 0 < quote.bid <= quote.ask:
            raise FeedError(f"crossed or empty book: bid {quote.bid}, ask {quote.ask}")
        return quote


def resample(candles: list[Candle], minutes: int) -> list[Candle]:
    """Group 1-minute candles into clock-aligned buckets. A bucket whose time has not fully passed is dropped."""
    if not candles:
        return []
    width = minutes * 60
    covered_until = candles[-1].ts + 60
    out: list[Candle] = []
    group: list[Candle] = []
    bucket = None
    for c in candles:
        start = c.ts - c.ts % width
        if start != bucket and group:
            out.append(_merge(bucket, group))
            group = []
        bucket = start
        group.append(c)
    if group and bucket is not None and bucket + width <= covered_until:
        out.append(_merge(bucket, group))
    return out


def _merge(ts: int, group: list[Candle]) -> Candle:
    return Candle(
        ts,
        group[0].open,
        max(c.high for c in group),
        min(c.low for c in group),
        group[-1].close,
        sum(c.volume for c in group),
    )
