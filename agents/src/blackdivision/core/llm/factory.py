from ..config import Settings
from .anthropic_provider import AnthropicProvider
from .base import LLMProvider
from .budget import BudgetedProvider
from .fake import FakeProvider


def make_provider(settings: Settings) -> BudgetedProvider:
    inner: LLMProvider
    if settings.llm_provider == "anthropic":
        inner = AnthropicProvider(settings.anthropic_api_key, settings.anthropic_model, timeout=settings.llm_timeout,
                                  team_timeout=settings.llm_team_timeout)
    else:
        inner = FakeProvider(settings.business_language)
    return BudgetedProvider(inner, settings.llm_daily_limit, team_share=settings.llm_team_share)
