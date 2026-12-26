"""Shared knowledge base: BM25 search over the entries the owner keeps in Laravel."""

import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from rank_bm25 import BM25Okapi

from .text import tokenize


@dataclass(frozen=True)
class KnowledgeEntry:
    id: int
    title: str
    body: str
    category: str


@dataclass(frozen=True)
class Hit:
    entry: KnowledgeEntry
    score: float


class KnowledgeBase:
    def __init__(
        self,
        loader: Callable[[], Awaitable[list[KnowledgeEntry]]],
        ttl: int,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._loader = loader
        self._ttl = ttl
        self._clock = clock
        self._loaded_at: float | None = None
        self._entries: list[KnowledgeEntry] = []
        self._index: BM25Okapi | None = None

    async def _ensure_fresh(self) -> None:
        now = self._clock()
        if self._loaded_at is not None and now - self._loaded_at < self._ttl:
            return
        self._entries = await self._loader()
        corpus = [tokenize(f"{e.title} {e.body}") for e in self._entries]
        self._index = BM25Okapi(corpus) if corpus and any(corpus) else None
        self._loaded_at = now

    async def ranked(self, query: str) -> list[KnowledgeEntry]:
        """Every entry, the ones that fit the query best first."""
        await self._ensure_fresh()
        hits = [hit.entry for hit in await self.search(query, k=len(self._entries))]
        return hits + [e for e in self._entries if e not in hits]

    async def search(self, query: str, k: int = 3) -> list[Hit]:
        await self._ensure_fresh()
        tokens = tokenize(query)
        if self._index is None or not tokens:
            return []
        scores = self._index.get_scores(tokens)
        ranked = sorted(zip(self._entries, scores, strict=True), key=lambda pair: pair[1], reverse=True)
        return [Hit(entry, float(score)) for entry, score in ranked[:k] if score > 0]


class DepartmentKnowledge:
    """One knowledge base per department, so a team never reads what another department wrote down."""

    def __init__(self, loader: Callable[[str], Awaitable[list[KnowledgeEntry]]], ttl: int) -> None:
        self._loader = loader
        self._ttl = ttl
        self._bases: dict[str, KnowledgeBase] = {}

    def of(self, department: str) -> KnowledgeBase:
        if department not in self._bases:
            self._bases[department] = KnowledgeBase(lambda: self._loader(department), ttl=self._ttl)
        return self._bases[department]
