"""Small text helpers shared by every department (Dutch + English)."""

import re
import unicodedata

STOPWORDS = frozenset(
    """
    de het een en of maar dat die dit deze is zijn was waren ben bent wordt worden word
    ik je jij u we wij jullie ze zij hij hem haar mijn me mij ons onze uw jouw hun
    van voor op in aan met om tot bij naar uit over door als dan ook nog al wel niet geen
    wat wie waar welke hoe hoeveel wanneer waarom hoelang er hier daar te zo heel erg kan kunnen kun moet moeten mag
    zou zouden wil willen hebben heb hebt heeft had graag even toch nou hoi hallo hey dag
    the a an and or but that this these those is are was were be been am i you we they he she it
    my your our their me us him her of for on at to from with by as into about can could would
    should do does did have has had what who where which how when why please hi hello thanks
    """.split()
)

_TOKEN = re.compile(r"[a-z0-9]+")


def strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


def tokenize(text: str) -> list[str]:
    """Lowercase, accent-free content words; stopwords and one-letter tokens removed."""
    words = _TOKEN.findall(strip_accents(text.lower()))
    return [w for w in words if w not in STOPWORDS and (len(w) > 1 or w.isdigit())]


def question_key(text: str) -> str:
    """Order-independent fingerprint of a question, used to spot repeats."""
    return " ".join(sorted(set(tokenize(text))))
