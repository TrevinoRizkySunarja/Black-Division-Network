from typing import Literal, Protocol

Task = Literal["answer", "check", "reply", "report"]


class LLMUnavailable(Exception):
    """The model could not be reached or rejected the request; callers hand off to a human."""


class LLMRefused(Exception):
    """The model (and its fallback) declined; callers hand off to a human."""


class LLMProvider(Protocol):
    async def complete(self, task: Task, system: str, user: str) -> str: ...
