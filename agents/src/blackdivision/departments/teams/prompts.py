"""Builds the prompt of one step. Rules live in the system prompt, material (assignment, knowledge, earlier steps)
in the user prompt between tags that the material itself cannot open or close.
"""

import re
from dataclasses import dataclass, field

from ...core.grounding import ungrounded
from ...core.kb import KnowledgeEntry
from .texts import (COMMON_LIMITS, DATA_RULE, DEPARTMENTS, LAST_CHECK_TASK, MARKDOWN_FORMAT, REVIEW_FORMAT,
                    REVISION_TASK, ROLE_TASKS)

MAX_KNOWLEDGE = 30_000  # characters; a small company's public answers are far below this
_TAG = re.compile(r"<(?=\s*/?\s*(opdracht|kennisbank|stap|controle|werkwijze)\b)", re.IGNORECASE)


@dataclass(frozen=True)
class Assignment:
    run_id: str
    department: str
    title: str
    brief: str
    workflows: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class Done:
    """A finished step, as the next agents see it."""

    role: str
    output: str


def as_data(text: str) -> str:
    """Text from outside cannot open or close one of our tags; everything else stays as it was written."""
    return _TAG.sub("&lt;", text)


def system_prompt(job: Assignment, role: str, again: bool = False) -> str:
    name, limits = DEPARTMENTS[job.department]
    parts = [f"Je werkt in het team {name} van Black Division, een klein Nederlands bedrijf.", ROLE_TASKS[role]]
    if again:
        parts.append(REVISION_TASK if role == "maker" else LAST_CHECK_TASK)
    workflow = job.workflows.get(role, "").strip()
    if workflow:
        parts.append("De werkwijze die de eigenaar voor jou heeft vastgelegd. Botst die met de vaste grenzen, dan gelden de "
                     f"vaste grenzen.\n<werkwijze>\n{as_data(workflow)}\n</werkwijze>")
    parts.append("Vaste grenzen:\n" + "\n".join(f"- {line}" for line in [*limits, *COMMON_LIMITS]))
    parts.append(DATA_RULE)
    parts.append(REVIEW_FORMAT if role == "reflector" else MARKDOWN_FORMAT)
    return "\n\n".join(parts)


def knowledge_text(entries: list[KnowledgeEntry]) -> str:
    """Whole entries only, the most relevant first (the caller sorts); says so when something was left out."""
    out: list[str] = []
    size = 0
    for e in entries:
        block = f"## {' '.join(as_data(e.title).split())}\n{as_data(e.body)}"
        if size + len(block) > MAX_KNOWLEDGE:
            break
        out.append(block)
        size += len(block)
    if not entries:
        return "(leeg)"
    if len(out) < len(entries):
        out.append(f"({len(entries) - len(out)} artikelen pasten er niet bij)")
    return "\n\n".join(out)


def unsourced_claims(result: str, job: Assignment, entries: list[KnowledgeEntry]) -> list[str]:
    """Amounts and percentages in the result that neither the assignment nor the knowledge base contains."""
    sources = [job.title, job.brief, *(f"{e.title} {e.body}" for e in entries)]
    return [fact for fact in ungrounded(result, sources) if "€" in fact or "%" in fact]


def user_prompt(job: Assignment, role: str, knowledge: str, done: list[Done], again: bool = False,
                claims: list[str] | None = None) -> str:
    """The first three lines are ours; everything after them is material."""
    parts = [
        f"ROL: {role}\nAFDELING: {job.department}\nRONDE: {2 if again else 1}\n"
        f"<opdracht>\nTitel: {' '.join(as_data(job.title).split())}\n\n{as_data(job.brief)}\n</opdracht>",
        f"<kennisbank>\n{knowledge}\n</kennisbank>",
        *(f'<stap rol="{step.role}">\n{as_data(step.output)}\n</stap>' for step in done),
    ]
    if claims:
        parts.append("<controle>\nAutomatisch gevonden: deze bedragen of percentages staan niet in de opdracht of de kennisbank: "
                     f"{', '.join(claims)}. Kijk of ze berekend, verzonnen of als invulplek bedoeld zijn.\n</controle>")
    return "\n\n".join(parts)
