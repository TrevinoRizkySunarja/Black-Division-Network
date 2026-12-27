"""Claude via the official Anthropic SDK.

- Claude Opus 5.5 cannot have thinking disabled; `effort` is the control (low for chat-sized tasks).
- Server-side refusal fallback is on by default (`fallbacks: "default"`).
- A cut-off answer becomes LLMCutOff (also an LLMUnavailable), so half an answer never reaches anyone.
- Any API/network error becomes LLMUnavailable, a refusal becomes LLMRefused: the Commander
  then hands the conversation to a person instead of guessing.
"""

import logging
from typing import Any

import anthropic

from .base import TEAM_TASKS, LLMCutOff, LLMRefused, LLMUnavailable, Task

log = logging.getLogger(__name__)

EFFORT: dict[Task, str] = {"answer": "low", "check": "low", "reply": "low", "report": "medium",
                          "think": "medium", "make": "medium", "review": "medium", "pilot": "medium"}


class AnthropicProvider:
    def __init__(
        self, api_key: str | None, model: str, client: anthropic.AsyncAnthropic | None = None, timeout: float = 15.0,
        team_timeout: float = 180.0,
    ) -> None:
        # No key given: the SDK resolves ANTHROPIC_API_KEY or an `ant auth login` profile itself.
        # One retry at most and a hard timeout, so a slow call becomes a handoff instead of a hang.
        options = {"timeout": timeout, "max_retries": 1}
        self.client = client or (anthropic.AsyncAnthropic(api_key=api_key, **options) if api_key else anthropic.AsyncAnthropic(**options))
        self.model = model
        self.team_timeout = team_timeout

    async def complete(self, task: Task, system: str, user: str, schema: dict[str, Any] | None = None) -> str:
        output_config: dict[str, Any] = {"effort": EFFORT[task]}
        if schema is not None:
            output_config["format"] = {"type": "json_schema", "schema": schema}
        try:
            response = await self.client.beta.messages.create(
                model=self.model,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": user}],
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                **({"timeout": self.team_timeout} if task in TEAM_TASKS else {}),
            )
        except anthropic.APIConnectionError as exc:
            raise LLMUnavailable("cannot reach the Claude API") from exc
        except anthropic.RateLimitError as exc:
            raise LLMUnavailable("rate limited by the Claude API") from exc
        except anthropic.APIStatusError as exc:
            raise LLMUnavailable(f"Claude API error {exc.status_code}") from exc

        if response.stop_reason == "refusal":
            category = response.stop_details.category if response.stop_details else None
            log.warning("model refused (%s)", category)
            raise LLMRefused(str(category))
        if response.stop_reason in ("max_tokens", "model_context_window_exceeded"):
            log.warning("model answer was cut off (%s, task %s)", response.stop_reason, task)
            raise LLMCutOff("the answer was cut off")
        if response.stop_reason == "schema_enforcement_failed":
            raise LLMUnavailable("the answer did not fit the schema")

        return "".join(block.text for block in response.content if block.type == "text").strip()
