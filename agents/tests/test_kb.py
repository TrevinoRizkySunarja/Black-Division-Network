from blackdivision.core.kb import KnowledgeBase, KnowledgeEntry
from blackdivision.core.text import question_key, tokenize

ENTRIES = [
    KnowledgeEntry(1, "Openingstijden", "We zijn open van maandag tot en met vrijdag van 09:00 tot 18:00.", "faq"),
    KnowledgeEntry(2, "Prijzen reparaties", "Binnenband plakken kost 12,50 euro. Kleine onderhoudsbeurt kost 45 euro.", "pricing"),
    KnowledgeEntry(3, "Garantie", "Op reparaties geven we 3 maanden garantie.", "policy"),
]


def make_kb(clock=lambda: 0.0, entries=ENTRIES, calls=None):
    async def loader():
        if calls is not None:
            calls.append(1)
        return list(entries)

    return KnowledgeBase(loader, ttl=60, clock=clock)


def test_tokenize_drops_stopwords_and_accents():
    assert tokenize("Wat zijn de openingstijden? Café!") == ["openingstijden", "cafe"]


def test_question_key_is_order_independent():
    assert question_key("open zondag wanneer") == question_key("Wanneer open op zondag?")


async def test_search_ranks_matching_entry_first():
    hits = await make_kb().search("Wat zijn jullie openingstijden?")
    assert hits[0].entry.id == 1
    assert hits[0].score > 0


async def test_search_returns_empty_for_unrelated_query():
    assert await make_kb().search("kunnen jullie mijn auto wassen") == []


async def test_cache_reloads_after_ttl():
    now = [0.0]
    calls: list[int] = []
    kb = make_kb(clock=lambda: now[0], calls=calls)
    await kb.search("garantie")
    await kb.search("garantie")
    assert len(calls) == 1
    now[0] = 61.0
    await kb.search("garantie")
    assert len(calls) == 2
