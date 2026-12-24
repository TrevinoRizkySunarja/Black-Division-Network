"""News: is the tape quiet or loud? It describes, it does not predict.

Loud
- for 60 minutes after a headline (from the configured public RSS feeds) with a high-impact term, and
- for 30 minutes (settings) after a 1-minute BTC candle whose range is above 3x the median range of the 60
  candles before it.
Otherwise quiet. Risk blocks new entries while it is loud; exits and stops keep running.
"""

import html
import logging
import re
import statistics
import xml.etree.ElementTree as ET
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime

import httpx

from .models import Candle

log = logging.getLogger(__name__)

TERMS = ("hack", "exploit", "SEC", "ETF", "liquidation", "halt", "outage", "ban", "bankrupt", "delist")
MAX_FEED_CHARS = 2_000_000
MAX_HEADLINES = 1000
MAX_TITLE_CHARS = 1000
_SUFFIX = r"(?:s|es|ed|ing|ers?|ned|ning|cy)?"


def _patterns(terms: tuple[str, ...]) -> list[re.Pattern]:
    """Lower-case terms match any case plus common word endings; acronyms (SEC, ETF) match case-sensitively."""
    words = [t for t in terms if not t.isupper()]
    acronyms = [t for t in terms if t.isupper()]
    out = []
    if words:
        out.append(re.compile(r"\b(?:" + "|".join(map(re.escape, words)) + r")" + _SUFFIX + r"\b", re.IGNORECASE))
    if acronyms:
        out.append(re.compile(r"\b(?:" + "|".join(map(re.escape, acronyms)) + r")s?\b"))
    return out


_DEFAULT_PATTERNS = _patterns(TERMS)


def matches_term(title: str, terms: tuple[str, ...] = TERMS) -> bool:
    patterns = _DEFAULT_PATTERNS if terms == TERMS else _patterns(terms)
    return any(p.search(title) for p in patterns)


def _clean(text: str) -> str:
    text = html.unescape(re.sub(r"<[^>]*>", " ", text[:MAX_TITLE_CHARS]))  # the regex is slow on a huge title
    return re.sub(r"\s+", " ", text).strip()[:300]


def _date(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        at = parsedate_to_datetime(raw.strip())
    except (TypeError, ValueError, IndexError):
        return None
    return (at if at.tzinfo else at.replace(tzinfo=UTC)).astimezone(UTC)


def parse_rss(text: str) -> list[dict]:
    """Items as {title, url, at}. Bad XML gives an empty list; DTDs and entities are refused outright."""
    lowered = text[:4096].lower()
    if len(text) > MAX_FEED_CHARS or "<!doctype" in lowered or "<!entity" in text.lower():
        return []
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return []
    items = []
    for item in root.iter("item"):
        title = _clean(item.findtext("title") or "")
        if not title:
            continue
        items.append({"title": title, "url": (item.findtext("link") or "").strip()[:500], "at": _date(item.findtext("pubDate"))})
    return items


class NewsWatch:
    def __init__(self, guard, feeds: list[str], terms: tuple[str, ...] = TERMS, window: timedelta = timedelta(minutes=60),
                 spike: float = 3.0, spike_window: timedelta | None = None, median_window: int = 60,
                 min_history: int = 20) -> None:
        self._guard = guard
        self.feeds = list(feeds)
        self.terms = terms
        self.window = window
        self.spike = spike
        self.spike_window = window if spike_window is None else spike_window
        self.median_window = median_window
        self.min_history = min_history
        self._headlines: dict[str, dict] = {}
        self._state: str | None = None
        self._since: datetime | None = None

    async def poll(self, now: datetime) -> int:
        """Read every feed once; returns how many could be read. A failing feed is logged and skipped."""
        read = 0
        for feed in self.feeds:
            try:
                text = await self._guard.get_text(feed)
            except httpx.HTTPError as exc:
                log.warning("news feed %s failed: %s", feed, exc)
                continue
            read += 1
            for item in parse_rss(text):
                key = item["url"] or item["title"]
                if key in self._headlines:
                    continue  # keeps its first-seen time
                at = min(item["at"] or now, now)
                self._headlines[key] = {"title": item["title"], "url": item["url"], "at": at,
                                        "loud": matches_term(item["title"], self.terms)}
        if len(self._headlines) > MAX_HEADLINES:
            keep = sorted(self._headlines.items(), key=lambda kv: kv[1]["at"], reverse=True)[:MAX_HEADLINES]
            self._headlines = dict(keep)
        return read

    def loud_headline(self, now: datetime) -> dict | None:
        """The newest high-impact headline of the last 60 minutes, if any."""
        hits = [h for h in self._headlines.values() if h["loud"] and now - self.window <= h["at"] <= now]
        return max(hits, key=lambda h: h["at"]) if hits else None

    def spike_at(self, now: datetime, btc_candles: list[Candle]) -> int | None:
        """Open time of the newest range spike inside the spike window, if any."""
        cutoff = now.timestamp() - self.spike_window.total_seconds()
        ranges = [c.high - c.low for c in btc_candles]
        for i in range(len(btc_candles) - 1, -1, -1):
            if btc_candles[i].ts < cutoff:
                break
            prior = ranges[max(0, i - self.median_window):i]
            if len(prior) < self.min_history:
                continue
            median = statistics.median(prior)
            if median > 0 and ranges[i] > self.spike * median:
                return btc_candles[i].ts
        return None

    def is_loud(self, now: datetime, btc_candles: list[Candle]) -> bool:
        return self.loud_headline(now) is not None or self.spike_at(now, btc_candles) is not None

    def state(self, now: datetime, btc_candles: list[Candle]) -> dict:
        current = "loud" if self.is_loud(now, btc_candles) else "quiet"
        if current != self._state:
            self._state, self._since = current, now
        latest = sorted(self._headlines.values(), key=lambda h: h["at"], reverse=True)
        cause = self.loud_headline(now)
        reason = None
        if cause is not None:
            reason = cause["title"]
            latest = [cause] + [h for h in latest if h is not cause]  # shown first in the portal
        elif current == "loud":
            reason = "Koerssprong op BTC/EUR"
        return {
            "state": current,
            "since": self._since.isoformat(),
            "reason": reason,  # what Laravel writes in the activity log
            "headlines": [{"title": h["title"], "url": h["url"], "at": h["at"].isoformat()} for h in latest[:5]],
        }
