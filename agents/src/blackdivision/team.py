"""Wires the service together: the live chat team (bus, shared tools, LLM, three agents) and the team runs."""

from dataclasses import dataclass

from .core.bus import Bus, Message
from .core.config import Settings
from .core.kb import DepartmentKnowledge, KnowledgeBase
from .core.laravel import LaravelClient
from .core.llm import LLMProvider, make_provider
from .core.tools import ToolRegistry, build_registry
from .departments.customer.commander import Commander
from .departments.customer.predictor import Predictor
from .departments.customer.tracker import Tracker
from .departments.teams.runner import TeamRunner


@dataclass
class Team:
    bus: Bus
    registry: ToolRegistry
    tracker: Tracker
    predictor: Predictor
    commander: Commander
    llm: LLMProvider
    provider_name: str
    laravel: LaravelClient
    runs: TeamRunner


def build_team(settings: Settings, laravel: LaravelClient | None = None, llm: LLMProvider | None = None) -> Team:
    laravel = laravel or LaravelClient(settings.laravel_url, settings.service_token)
    # The customer team answers strangers: it only ever sees the public entries (no SOPs, no contracts, nothing of a
    # department). The team runs get their own knowledge below, and the two never share a cache.
    kb = KnowledgeBase(lambda: laravel.knowledge(audience="public"), ttl=settings.kb_cache_ttl)
    registry = build_registry(laravel, kb)
    llm = llm or make_provider(settings)
    bus = Bus()

    async def mirror(msg: Message) -> None:
        # The agents' conversation shows up in the owner's activity feed.
        await laravel.post_event(msg.sender, f"bus.{msg.type}", f"{msg.sender} -> {msg.recipient}: {msg.type}")

    bus.add_observer(mirror)
    return Team(
        bus=bus,
        registry=registry,
        tracker=Tracker(bus, registry, settings),
        predictor=Predictor(bus, registry, llm, settings),
        commander=Commander(bus, registry, llm, settings),
        llm=llm,
        provider_name=settings.llm_provider,
        laravel=laravel,
        runs=TeamRunner(laravel, DepartmentKnowledge(laravel.department_knowledge, settings.kb_cache_ttl), llm,
                        settings.team_max_runs, settings.team_max_waiting, settings.team_max_wait),
    )
