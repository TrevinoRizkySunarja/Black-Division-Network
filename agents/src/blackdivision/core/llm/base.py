from typing import Any, Literal, Protocol

# answer/check/reply/report: the customer department. think/make/review: one step of a team run. pilot: the review of the trading Pilot.
Task = Literal["answer", "check", "reply", "report", "think", "make", "review", "pilot"]
TEAM_TASKS: frozenset[Task] = frozenset({"think", "make", "review", "pilot"})  # long texts, nobody waits in a chat window


class LLMUnavailable(Exception):
    """The model could not be reached or rejected the request; callers hand off to a human."""


class LLMCutOff(LLMUnavailable):
    """The answer hit the length limit: half a text is never used as if it were whole."""


class LLMRefused(Exception):
    """The model (and its fallback) declined; callers hand off to a human."""


class LLMProvider(Protocol):
    async def complete(self, task: Task, system: str, user: str, schema: dict[str, Any] | None = None) -> str:
        """The answer as text. With a JSON schema: a JSON text the caller still has to validate."""
        ...
