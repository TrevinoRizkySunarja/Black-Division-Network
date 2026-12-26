"""One run: the order, the hand-over, one revision at most, and what a failure looks like."""

import asyncio
import logging

import httpx
import pytest

from blackdivision.core.kb import KnowledgeEntry
from blackdivision.core.laravel import RunGone
from blackdivision.core.llm import BudgetedProvider, BudgetExceeded, FakeProvider, LLMCutOff, LLMRefused, LLMUnavailable
from blackdivision.departments.teams.runner import REVIEW_SCHEMA, Review, TooBusy
from blackdivision.departments.teams.texts import DEPARTMENTS, ERRORS

from .helpers import BRIEF, Reports, Script, job, play, review, runner

ORDER = ["tracker", "predictor", "commander", "maker", "reflector"]


async def test_five_agents_work_in_order_and_the_result_waits_for_approval():
    reports, llm = Reports(), Script(review("approved", "Kijk de knop na."))
    await play(runner(reports, llm), job())

    assert [(s["position"], s["role"], s["status"]) for s in reports.steps] == [
        (i + 1, role, status) for i, role in enumerate(ORDER) for status in ("running", "done")]
    assert [s["agent"] for s in reports.done()] == [f"ads_{r}" for r in ORDER]
    assert [s["verdict"] for s in reports.done()] == [None] * 4 + ["approved"]
    assert "Kijk de knop na." in reports.done()[-1]["output"]
    assert [r["status"] for r in reports.runs] == ["running", "review"]
    assert reports.runs[-1]["result"] == "make 1"


async def test_every_agent_reads_the_assignment_the_knowledge_and_all_earlier_steps():
    llm = Script(review())
    await play(runner(Reports(), llm), job())
    for n, call in enumerate(llm.calls):
        assert BRIEF in call["user"] and "€ 45 per maand" in call["user"]
        assert call["user"].count("<stap rol=") == n
    assert [c["schema"] for c in llm.calls] == [None] * 4 + [REVIEW_SCHEMA]


async def test_a_revision_happens_once_and_is_checked_again():
    reports, llm = Reports(), Script(review("revise", "De belofte mist een bron."), review("approved"))
    await play(runner(reports, llm), job())
    assert [(s["position"], s["role"], s["verdict"]) for s in reports.done()][3:] == [
        (4, "maker", None), (5, "reflector", "revise"), (6, "maker", None), (7, "reflector", "approved")]
    assert "De belofte mist een bron." in llm.calls[5]["user"]
    assert reports.runs[-1] == {**reports.runs[-1], "status": "review", "result": "make 2"}


async def test_after_one_revision_the_owner_gets_it_with_the_open_remarks():
    reports, llm = Reports(), Script(review("revise", "Punt een"), review("revise", "Punt twee"))
    await play(runner(reports, llm), job())
    assert len(llm.calls) == 7
    assert reports.runs[-1]["status"] == "review"
    assert reports.runs[-1]["result"].startswith("make 2") and "Punt twee" in reports.runs[-1]["result"]


async def test_an_unreadable_review_is_asked_once_more_and_then_fails():
    reports = Reports()
    await play(runner(reports, Script("Prima hoor!", review())), job())
    assert reports.runs[-1]["status"] == "review"

    reports = Reports()
    await play(runner(reports, Script("Prima hoor!", review("revise"))), job())  # a send-back without a reason
    assert reports.runs[-1]["error"] == ERRORS["invalid_review"]
    assert reports.steps[-1]["role"] == "reflector" and reports.steps[-1]["status"] == "failed"


def test_the_review_form_is_strict_about_the_verdict():
    for bad in ('{"verdict":"ok","summary":"x","remarks":[]}', '{"summary":"x","remarks":[]}', "[]", ""):
        with pytest.raises(ValueError):
            Review.model_validate_json(bad)


@pytest.mark.parametrize(("error", "reason"), [
    (BudgetExceeded(), "budget"), (LLMRefused("cyber"), "refused"), (LLMCutOff(), "cut_off"), (LLMUnavailable(), "unavailable"),
    (RuntimeError("geheim detail"), "internal"),
])
async def test_a_failed_run_says_why_in_dutch_at_the_step_where_it_stopped(error, reason):
    reports = Reports()
    await play(runner(reports, Script(fail=error, fail_at=2)), job())
    assert reports.runs[-1] == {**reports.runs[-1], "status": "failed", "result": None, "error": ERRORS[reason]}
    assert (reports.steps[-1]["position"], reports.steps[-1]["status"]) == (2, "failed")


async def test_the_daily_budget_counts_for_teams_too():
    reports = Reports()
    await play(runner(reports, BudgetedProvider(FakeProvider(), daily_limit=3)), job())
    assert reports.runs[-1]["error"] == ERRORS["budget"]
    assert len(reports.done()) == 3


async def test_an_empty_answer_is_a_failure():
    class Silent(Script):
        async def complete(self, task, system, user, schema=None):
            return "  "

    reports = Reports()
    await play(runner(reports, Silent()), job())
    assert reports.runs[-1]["error"] == ERRORS["empty"]


async def test_a_hiccup_in_laravel_is_tried_again_and_a_closed_run_stops_the_work():
    class Shaky(Reports):
        failures = 2

        async def update_step(self, *args, **kwargs):
            if self.failures:
                self.failures -= 1
                raise httpx.ConnectError("down")
            await super().update_step(*args, **kwargs)

    reports = Shaky()
    await play(runner(reports, Script(review())), job())
    assert reports.runs[-1]["status"] == "review" and len(reports.done()) == 5

    class Gone(Reports):
        async def update_step(self, *args, **kwargs):
            raise RunGone("HTTP 409")

    reports, llm = Gone(), Script()
    await play(runner(reports, llm), job())
    assert llm.calls == [] and [r["status"] for r in reports.runs] == ["running"]


async def test_a_failure_reaches_the_run_even_when_its_step_takes_no_more_updates():
    class StepIsDone(Reports):
        async def update_step(self, uuid, position, role, agent, status, output=None, verdict=None):
            if status == "failed":
                raise RunGone("HTTP 409")
            await super().update_step(uuid, position, role, agent, status, output, verdict)

    reports = StepIsDone()
    await play(runner(reports, Script(fail=LLMUnavailable())), job())
    assert reports.runs[-1]["error"] == ERRORS["unavailable"]


async def test_the_knowledge_base_being_down_is_named():
    async def broken(department: str):
        raise httpx.ConnectError("down")

    reports = Reports()
    await play(runner(reports, Script(), load=broken), job())
    assert reports.runs[-1]["error"] == ERRORS["knowledge"]


async def test_a_team_reads_the_knowledge_of_its_own_department_only():
    async def load(department: str):
        return [KnowledgeEntry(1, "Algemeen", "Voor iedereen.", "faq"), KnowledgeEntry(2, "Eigen", f"GEHEIM-{department}", "sop")]

    for department, other in (("ads", "books"), ("books", "ads")):
        llm = Script(review())
        await play(runner(Reports(), llm, load=load), job(department))
        asked = "\n".join(call["system"] + call["user"] for call in llm.calls)
        assert f"GEHEIM-{department}" in asked and f"GEHEIM-{other}" not in asked


async def test_two_teams_on_the_same_runner_do_not_share_knowledge():
    async def load(department: str):
        return [KnowledgeEntry(1, "Eigen", f"GEHEIM-{department}", "sop")]

    llm = Script(review(), review(), review())
    team = runner(Reports(), llm, load=load)
    for n, department in enumerate(("ads", "books", "ads")):
        before = len(llm.calls)
        await play(team, job(department, run_id=f"0b0e4b1e-6d8c-4a55-9d0e-0d6f3f0c9a1{n}"))
        asked = "\n".join(call["user"] for call in llm.calls[before:])
        assert f"GEHEIM-{department}" in asked and f"GEHEIM-{'books' if department == 'ads' else 'ads'}" not in asked


class Gate(Script):
    """A model that waits until the test opens the gate."""

    def __init__(self, *reviews: str) -> None:
        super().__init__(*reviews)
        self.open = asyncio.Event()
        self.busy = self.most = 0

    async def complete(self, task, system, user, schema=None) -> str:
        self.busy += 1
        self.most = max(self.most, self.busy)
        try:
            await self.open.wait()
            await asyncio.sleep(0)
            return review() if task == "review" else "tekst"
        finally:
            self.busy -= 1


async def test_only_so_many_runs_at_once_and_a_full_queue_refuses():
    reports, llm = Reports(), Gate()
    team = runner(reports, llm, max_runs=2, max_waiting=1)
    for n in range(3):
        team.start(job(run_id=f"run-{n}"))
    team.start(job(run_id="run-0"))  # posted twice: runs once
    with pytest.raises(TooBusy):
        team.start(job(run_id="run-3"))
    tasks = list(team._active.values())
    assert len(tasks) == 3
    await asyncio.sleep(0.01)
    assert llm.busy == 2
    llm.open.set()
    await asyncio.gather(*tasks)
    assert llm.most == 2
    assert sorted(r["uuid"] for r in reports.runs if r["status"] == "review") == ["run-0", "run-1", "run-2"]
    assert team._active == {}


async def test_a_run_that_waits_too_long_fails_honestly():
    reports, llm = Reports(), Gate()
    team = runner(reports, llm, max_runs=1, max_waiting=1, max_wait=0.02)
    team.start(job(run_id="first"))
    await asyncio.sleep(0)
    team.start(job(run_id="second"))
    await team._active["second"]
    assert reports.runs[-1] == {"uuid": "second", "status": "failed", "result": None, "error": ERRORS["too_busy"]}
    await team.close()


async def test_a_shutdown_stops_the_runs_and_says_so():
    reports, llm = Reports(), Gate()
    team = runner(reports, llm)
    team.start(job())
    await asyncio.sleep(0.01)
    await team.close()
    assert reports.runs[-1]["error"] == ERRORS["stopped"] and reports.steps[-1]["status"] == "failed"
    assert team._active == {}
    with pytest.raises(TooBusy):
        team.start(job())


async def test_logs_never_carry_the_assignment(caplog):
    caplog.set_level(logging.DEBUG)
    secret = "Klant Jansen, jansen@example.test"
    for llm in (Script("geen json " + secret, "nog steeds " + secret), Script(fail=RuntimeError(secret)), Script(review())):
        await play(runner(Reports(), llm), job(title=secret, brief=secret))
    assert "team run" in caplog.text and "ansen" not in caplog.text


@pytest.mark.parametrize("department", sorted(DEPARTMENTS))
async def test_the_offline_model_gives_a_complete_marked_example_for_every_department(department):
    reports = Reports()
    await play(runner(reports, FakeProvider()), job(department))
    assert reports.runs[-1]["status"] == "review"
    assert len(reports.done()) == 5
    assert all("offline testmodel" in s["output"] for s in reports.done())
    result = reports.runs[-1]["result"]
    assert "# Advertentie" in result and len(result) > 500
    assert "€" not in result and "%" not in result  # no invented amounts, not even in an example


async def test_the_offline_model_shows_a_revision_when_the_assignment_is_very_short():
    reports = Reports()
    await play(runner(reports, FakeProvider()), job(brief="Iets leuks."))
    assert [s["verdict"] for s in reports.done() if s["role"] == "reflector"] == ["revise", "approved"]
    assert "## Aannames" in reports.runs[-1]["result"]
