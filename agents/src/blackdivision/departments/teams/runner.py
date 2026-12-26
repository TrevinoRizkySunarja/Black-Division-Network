"""Runs a team in the background: Tracker, Predictor, Commander, Maker, Reflector, and at most one revision.

Every step and the end are reported to Laravel, which owns the run. Whatever goes wrong becomes a failed run with a
Dutch reason, never silence. Logs carry the run id, the role and the kind of error: never the assignment or a text.
"""

import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from typing import Literal, Protocol

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from ...core.kb import DepartmentKnowledge, KnowledgeEntry
from ...core.laravel import RunGone
from ...core.llm import BudgetExceeded, LLMCutOff, LLMProvider, LLMRefused, LLMUnavailable, Task
from .prompts import Assignment, Done, knowledge_text, system_prompt, unsourced_claims, user_prompt
from .texts import ERRORS, agent_slug

log = logging.getLogger(__name__)

TASKS: dict[str, Task] = {"tracker": "think", "predictor": "think", "commander": "think", "maker": "make", "reflector": "review"}
REPORT_PAUSES = (1.0, 4.0)  # seconds before the second and third attempt to reach Laravel
CLOSE_TIMEOUT = 5.0  # seconds a shutdown waits for the last reports


class Review(BaseModel):
    """What the Reflector must answer. A send-back without a reason is useless, so it is refused."""

    model_config = ConfigDict(extra="ignore")
    verdict: Literal["approved", "revise"]
    summary: str = Field(min_length=1, max_length=2000)
    remarks: list[str] = Field(max_length=30)

    @model_validator(mode="after")
    def _reasons(self) -> "Review":
        self.remarks = [r.strip() for r in self.remarks if r.strip()]
        if self.verdict == "revise" and not self.remarks:
            raise ValueError("revise needs at least one remark")
        return self

    def markdown(self) -> str:
        return "\n".join([self.summary.strip(), *(["", *(f"- {r}" for r in self.remarks)] if self.remarks else [])])


REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["approved", "revise"]},
        "summary": {"type": "string"},
        "remarks": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["verdict", "summary", "remarks"],
    "additionalProperties": False,
}


class RunFailed(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason  # a key of ERRORS


class TooBusy(Exception):
    """The queue is full: the caller gets a 503 and can try again later."""


class Reports(Protocol):
    async def update_run(self, uuid: str, status: str, result: str | None = None, error: str | None = None) -> None: ...
    async def update_step(self, uuid: str, position: int, role: str, agent: str, status: str, output: str | None = None,
                          verdict: str | None = None) -> None: ...


class TeamRunner:
    def __init__(self, reports: Reports, knowledge: DepartmentKnowledge, llm: LLMProvider, max_runs: int = 2, max_waiting: int = 8,
                 max_wait: float = 600.0, sleep: Callable[[float], Awaitable[None]] = asyncio.sleep) -> None:
        self._reports = reports
        self._knowledge = knowledge
        self._llm = llm
        self._slots = asyncio.Semaphore(max_runs)
        self._capacity = max_runs + max_waiting
        self._max_wait = max_wait
        self._sleep = sleep
        self._active: dict[str, asyncio.Task] = {}
        self._closing = False

    # --- lifecycle ---

    def start(self, job: Assignment) -> None:
        """Returns at once. The same run posted twice (a retried queue job) runs once."""
        if job.run_id in self._active:
            return
        if self._closing or len(self._active) >= self._capacity:
            raise TooBusy
        task = asyncio.create_task(self._guarded(job), name=f"team-run-{job.run_id}")
        self._active[job.run_id] = task
        task.add_done_callback(lambda _: self._active.pop(job.run_id, None))

    async def close(self) -> None:
        """Stops every run and gives each a moment to tell Laravel that it failed."""
        self._closing = True
        tasks = list(self._active.values())
        for task in tasks:
            task.cancel()
        if tasks:
            _, late = await asyncio.wait(tasks, timeout=CLOSE_TIMEOUT)
            for task in late:
                task.cancel()
            await asyncio.gather(*late, return_exceptions=True)

    async def _guarded(self, job: Assignment) -> None:
        current: list[tuple[int, str]] = []  # the step that is running, so a failure can be shown at the right place
        try:
            await self._wait_and_run(job, current)
            log.info("team run %s (%s) is waiting for approval", job.run_id, job.department)
        except RunGone:
            log.info("team run %s was already ended in Laravel; stopped", job.run_id)
        except asyncio.CancelledError:
            await self._fail(job, current, "stopped", retry=False)
            raise
        except RunFailed as exc:
            await self._fail(job, current, exc.reason)
        except Exception as exc:  # only the kind of error: a message can quote the assignment
            log.error("team run %s stopped on %s", job.run_id, type(exc).__name__)
            await self._fail(job, current, "internal")

    async def _fail(self, job: Assignment, current: list[tuple[int, str]], reason: str, retry: bool = True) -> None:
        log.warning("team run %s (%s) failed: %s", job.run_id, job.department, reason)
        pauses = REPORT_PAUSES if retry else ()
        if current:
            position, role = current[-1]
            with contextlib.suppress(httpx.HTTPError, RunGone):  # the run itself matters more than its step
                await self._reports.update_step(job.run_id, position, role, agent_slug(job.department, role), "failed")
        try:
            await self._report(pauses, self._reports.update_run, job.run_id, "failed", error=ERRORS[reason])
        except Exception as exc:  # Laravel marks a silent run as failed after 15 minutes
            log.warning("could not report the failure of team run %s (%s)", job.run_id, type(exc).__name__)

    async def _wait_and_run(self, job: Assignment, current: list[tuple[int, str]]) -> None:
        try:
            async with asyncio.timeout(self._max_wait):
                await self._slots.acquire()
        except TimeoutError:
            raise RunFailed("too_busy") from None
        try:
            await self._run(job, current)
        finally:
            self._slots.release()

    # --- the round ---

    async def _run(self, job: Assignment, current: list[tuple[int, str]]) -> None:
        await self._report(REPORT_PAUSES, self._reports.update_run, job.run_id, "running")
        try:
            entries = await self._knowledge.of(job.department).ranked(f"{job.title} {job.brief}")
        except httpx.HTTPError:
            raise RunFailed("knowledge") from None
        knowledge = knowledge_text(entries)
        done: list[Done] = []

        for role in ("tracker", "predictor", "commander", "maker"):
            await self._step(job, role, knowledge, done, current)
        review = await self._review(job, knowledge, entries, done, current)
        if review.verdict == "revise":
            await self._step(job, "maker", knowledge, done, current, again=True)
            review = await self._review(job, knowledge, entries, done, current, again=True)

        result = next(step.output for step in reversed(done) if step.role == "maker")
        if review.verdict == "revise":  # one revision is the limit: the owner decides, with the open points in view
            result += "\n\n---\n\n## Nog open volgens de Reflector\n\n" + review.markdown()
        await self._report(REPORT_PAUSES, self._reports.update_run, job.run_id, "review", result=result)

    async def _step(self, job: Assignment, role: str, knowledge: str, done: list[Done], current: list[tuple[int, str]],
                    again: bool = False) -> None:
        position = await self._begin(job, role, done, current)
        text = (await self._ask(role, system_prompt(job, role, again), user_prompt(job, role, knowledge, done, again))).strip()
        if not text:
            raise RunFailed("empty")
        await self._finish(job, role, position, text, current)
        done.append(Done(role, text))

    async def _review(self, job: Assignment, knowledge: str, entries: list[KnowledgeEntry], done: list[Done],
                      current: list[tuple[int, str]], again: bool = False) -> Review:
        claims = unsourced_claims(done[-1].output, job, entries)
        system = system_prompt(job, "reflector", again)
        user = user_prompt(job, "reflector", knowledge, done, again, claims)
        for _ in range(2):
            position = await self._begin(job, "reflector", done, current)
            try:
                review = Review.model_validate_json(await self._ask("reflector", system, user, REVIEW_SCHEMA))
            except ValidationError:
                log.warning("team run %s: the Reflector's answer did not fit the form", job.run_id)
                continue
            await self._finish(job, "reflector", position, review.markdown(), current, review.verdict)
            done.append(Done("reflector", f"Oordeel: {review.verdict}\n{review.markdown()}"))
            return review
        raise RunFailed("invalid_review")

    async def _ask(self, role: str, system: str, user: str, schema: dict | None = None) -> str:
        try:
            return await self._llm.complete(TASKS[role], system, user, schema)
        except BudgetExceeded:
            raise RunFailed("budget") from None
        except LLMRefused:
            raise RunFailed("refused") from None
        except LLMCutOff:
            raise RunFailed("cut_off") from None
        except LLMUnavailable:
            raise RunFailed("unavailable") from None

    async def _begin(self, job: Assignment, role: str, done: list[Done], current: list[tuple[int, str]]) -> int:
        position = len(done) + 1
        current[:] = [(position, role)]
        await self._report(REPORT_PAUSES, self._reports.update_step, job.run_id, position, role,
                           agent_slug(job.department, role), "running")
        return position

    async def _finish(self, job: Assignment, role: str, position: int, output: str, current: list[tuple[int, str]],
                      verdict: str | None = None) -> None:
        await self._report(REPORT_PAUSES, self._reports.update_step, job.run_id, position, role,
                           agent_slug(job.department, role), "done", output, verdict)
        current.clear()

    async def _report(self, pauses: tuple[float, ...], call: Callable[..., Awaitable[None]], *args, **kwargs) -> None:
        """A hiccup in Laravel must not throw away minutes of work: try again on network errors and 5xx."""
        for pause in (*pauses, None):
            try:
                return await call(*args, **kwargs)
            except httpx.HTTPError as exc:
                final = isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code < 500 and exc.response.status_code != 429
                if pause is None or final:
                    raise
            await self._sleep(pause)
