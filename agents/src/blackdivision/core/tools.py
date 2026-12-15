"""Shared tool registry with per-agent permissions (least privilege).

Every department's agents use the same registry; each agent only gets the tools it was granted.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from .kb import KnowledgeBase
from .laravel import LaravelClient


class ToolNotAllowed(Exception):
    pass


class UnknownTool(Exception):
    pass


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_schema: dict
    func: Callable[..., Awaitable[Any]]


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, Tool] = {}
        self._grants: dict[str, set[str]] = {}

    def register(self, tool: Tool) -> None:
        self._tools[tool.name] = tool

    def grant(self, agent: str, *names: str) -> None:
        for name in names:
            if name not in self._tools:
                raise UnknownTool(name)
        self._grants.setdefault(agent, set()).update(names)

    async def call(self, agent: str, name: str, /, **kwargs: Any) -> Any:
        tool = self._tools.get(name)
        if tool is None:
            raise UnknownTool(name)
        if name not in self._grants.get(agent, set()):
            raise ToolNotAllowed(f"{agent} may not use {name}")
        return await tool.func(**kwargs)

    def describe(self, agent: str) -> list[dict]:
        allowed = self._grants.get(agent, set())
        return [
            {"name": t.name, "description": t.description, "input_schema": t.input_schema}
            for t in self._tools.values()
            if t.name in allowed
        ]


def build_registry(laravel: LaravelClient, kb: KnowledgeBase) -> ToolRegistry:
    """The customer department's tools and who may use them."""
    registry = ToolRegistry()

    async def kb_search(query: str, k: int = 3):
        return await kb.search(query, k)

    async def get_conversation(id: int):
        return await laravel.conversation(id)

    async def propose_action(type: str, payload: dict, proposed_by: str, reason: str):
        return await laravel.propose_action(type, payload, proposed_by, reason)

    async def log_event(agent: str, type: str, summary: str, payload: dict | None = None):
        return await laravel.post_event(agent, type, summary, payload)

    async def recent_events(days: float = 1, type: str | None = None):
        return await laravel.events(datetime.now(UTC) - timedelta(days=days), type)

    obj = {"type": "object"}
    registry.register(Tool("kb_search", "Search the shared knowledge base", obj, kb_search))
    registry.register(Tool("get_conversation", "Read a chat conversation", obj, get_conversation))
    registry.register(Tool("propose_action", "Queue an action for the owner to approve", obj, propose_action))
    registry.register(Tool("log_event", "Write to the activity log", obj, log_event))
    registry.register(Tool("recent_events", "Read the activity log", obj, recent_events))

    registry.grant("tracker", "log_event", "recent_events", "get_conversation")
    registry.grant("predictor", "kb_search")
    registry.grant("commander", "kb_search", "get_conversation", "propose_action", "log_event", "recent_events")
    return registry
