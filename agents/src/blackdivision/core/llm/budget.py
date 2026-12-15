from collections.abc import Callable
from datetime import date

from .base import LLMProvider, Task


class BudgetExceeded(Exception):
    """The daily LLM call cap is reached; callers hand off without calling the model."""


class BudgetedProvider:
    """Caps model calls per day (cost guard). Resets when the date changes."""

    def __init__(self, inner: LLMProvider, daily_limit: int, today: Callable[[], date] = date.today) -> None:
        self.inner = inner
        self.daily_limit = daily_limit
        self._today = today
        self._day: date | None = None
        self._count = 0

    async def complete(self, task: Task, system: str, user: str) -> str:
        day = self._today()
        if day != self._day:
            self._day, self._count = day, 0
        if self._count >= self.daily_limit:
            raise BudgetExceeded(f"daily limit of {self.daily_limit} model calls reached")
        self._count += 1
        return await self.inner.complete(task, system, user)
