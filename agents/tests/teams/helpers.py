"""A Laravel that remembers the reports, and a model that answers from a script."""

import json

from blackdivision.core.kb import DepartmentKnowledge, KnowledgeEntry
from blackdivision.departments.teams.prompts import Assignment
from blackdivision.departments.teams.runner import TeamRunner

RUN = "0b0e4b1e-6d8c-4a55-9d0e-0d6f3f0c9a11"
BRIEF = "Maak een advertentie voor fietsenmakers in Rotterdam die hun telefoon niet kunnen opnemen tijdens het werk."
ENTRIES = [KnowledgeEntry(1, "Openingstijden", "Wij zijn open van 09:00 tot 18:00.", "faq"),
           KnowledgeEntry(2, "Prijzen", "De chatbot kost € 45 per maand.", "pricing")]


class Reports:
    def __init__(self) -> None:
        self.runs: list[dict] = []
        self.steps: list[dict] = []

    async def update_run(self, uuid, status, result=None, error=None) -> None:
        self.runs.append({"uuid": uuid, "status": status, "result": result, "error": error})

    async def update_step(self, uuid, position, role, agent, status, output=None, verdict=None) -> None:
        self.steps.append({"position": position, "role": role, "agent": agent, "status": status, "output": output, "verdict": verdict})

    def done(self) -> list[dict]:
        return [s for s in self.steps if s["status"] == "done"]


def review(verdict: str = "approved", *remarks: str) -> str:
    return json.dumps({"verdict": verdict, "summary": "Bekeken.", "remarks": list(remarks)})


class Script:
    """Answers think/make with a fixed text, and review with the scripted verdicts in order."""

    def __init__(self, *reviews: str, fail: Exception | None = None, fail_at: int = 1) -> None:
        self.reviews = list(reviews)
        self.fail = fail
        self.fail_at = fail_at
        self.calls: list[dict] = []

    async def complete(self, task, system, user, schema=None) -> str:
        self.calls.append({"task": task, "system": system, "user": user, "schema": schema})
        if self.fail and len(self.calls) == self.fail_at:
            raise self.fail
        if task == "review":
            return self.reviews.pop(0)
        return f"{task} {sum(c['task'] == task for c in self.calls)}"


def job(department: str = "ads", title: str = "Advertentie", brief: str = BRIEF, run_id: str = RUN, **workflows: str) -> Assignment:
    return Assignment(run_id, department, title, brief, workflows)


def runner(reports, llm, entries=ENTRIES, load=None, **options) -> TeamRunner:
    async def same_for_all(department: str):
        return list(entries)

    async def no_sleep(_: float) -> None:
        pass

    return TeamRunner(reports, DepartmentKnowledge(load or same_for_all, ttl=60), llm, sleep=no_sleep, **options)


async def play(team: TeamRunner, assignment: Assignment) -> None:
    team.start(assignment)
    await team._active[assignment.run_id]
