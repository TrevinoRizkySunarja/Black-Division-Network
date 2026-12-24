"""The only door to the network for the trading desk.

Allowed: GET on https://api.kraken.com/0/public/... (public market data) and GET on the exact RSS feed
URLs from the settings. Everything else raises BlockedHost before a request leaves the process. The
guard can only read: it has no method that sends a body, and it never follows redirects.
"""

from urllib.parse import unquote

import httpx

KRAKEN_HOST = "api.kraken.com"
KRAKEN_PUBLIC_PATH = "/0/public/"
MAX_BYTES = 5_000_000  # an RSS feed or a 720-candle OHLC reply is far below this


class BlockedHost(Exception):
    """A URL outside the allowlist. Never caught inside the trading package."""


def _key(url: httpx.URL) -> tuple:
    return (url.scheme, url.host, url.port, url.raw_path)


class GuardedClient:
    def __init__(self, client: httpx.AsyncClient, extra_allowed: list[str]) -> None:
        self._client = client
        self._feeds = {_key(httpx.URL(u)) for u in extra_allowed}

    def allowed(self, url: str | httpx.URL) -> bool:
        parsed = httpx.URL(url)
        if parsed.userinfo:
            return False
        if _key(parsed) in self._feeds:
            return True
        path = unquote(parsed.path)
        return (
            parsed.scheme == "https"
            and parsed.host == KRAKEN_HOST
            and parsed.port in (None, 443)
            and path.startswith(KRAKEN_PUBLIC_PATH)
            and ".." not in path
            and "\\" not in path
        )

    async def _get(self, url: str, params: dict | None) -> httpx.Response:
        target = httpx.URL(url, params=params) if params else httpx.URL(url)
        if not self.allowed(target):
            raise BlockedHost(f"{target.scheme}://{target.host}{target.path} is not on the trading allowlist")
        async with self._client.stream("GET", target, follow_redirects=False) as response:
            response.raise_for_status()
            body = bytearray()
            async for chunk in response.aiter_bytes():
                body += chunk
                if len(body) > MAX_BYTES:  # stop reading: a hostile feed must not fill the memory
                    raise httpx.HTTPError(f"response from {target.host} is too large")
        headers = {"Content-Type": response.headers.get("Content-Type", "")}
        return httpx.Response(response.status_code, content=bytes(body), headers=headers)

    async def get_json(self, url: str, params: dict | None = None) -> dict:
        return (await self._get(url, params)).json()

    async def get_text(self, url: str) -> str:
        return (await self._get(url, None)).text
