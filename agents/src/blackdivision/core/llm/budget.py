from collections.abc import Callable
from datetime import date
from typing import Any

from .base import TEAM_TASKS, LLMProvider, Task


class BudgetExceeded(Exception):
    """The daily LLM call cap is reached; callers hand off without calling the model."""


class BudgetedProvider:
    """Caps model calls per day (cost guard). Resets when the date changes.

    Team runs stop at `team_share` of the cap, so assignments never leave the live chat without a model.
    """

    def __init__(self, inner: LLMProvider, daily_limit: int, today: Callable[[], date] = date.today,
                 team_share: float = 1.0) -> None:
        self.inner = inner
        self.daily_limit = daily_limit
        self.team_limit = int(daily_limit * team_share)
        self._today = today
        self._day: date | None = None
        self._count = 0

    async def complete(self, task: Task, system: str, user: str, schema: dict[str, Any] | None = None) -> str:
        day = self._today()
        if day != self._day:
            self._day, self._count = day, 0
        limit = self.team_limit if task in TEAM_TASKS else self.daily_limit
        if self._count >= limit:
            raise BudgetExceeded(f"daily limit of {limit} model calls reached")
        self._count += 1
        return await self.inner.complete(task, system, user, schema)
