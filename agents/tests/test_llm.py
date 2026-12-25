from datetime import date

import json

import anthropic
import httpx2
import pytest

from blackdivision.core.config import Settings
from blackdivision.core.llm import (
    AnthropicProvider,
    BudgetedProvider,
    BudgetExceeded,
    FakeProvider,
    LLMCutOff,
    LLMRefused,
    LLMUnavailable,
    make_provider,
)


async def test_fake_answer_uses_first_source_sentence():
    user = "Vraag: wanneer open?\nSOURCE: Openingstijden\nWe zijn open van 09:00 tot 18:00. Zondag dicht.\nSOURCE: Iets anders\nBla."
    assert await FakeProvider().complete("answer", "sys", user) == "We zijn open van 09:00 tot 18:00."


async def test_fake_reply_has_no_digits():
    reply = await FakeProvider("nl").complete("reply", "sys", "Ik wil 50 euro terug")
    assert reply and not any(ch.isdigit() for ch in reply)


async def test_fake_check_and_report():
    fake = FakeProvider()
    assert await fake.complete("check", "s", "u") == "1.0"
    assert await fake.complete("report", "s", "3 chats\n\n1 handoff") == "# Rapport\n- 3 chats\n- 1 handoff"


async def test_budget_blocks_after_limit_and_resets_next_day():
    today = [date(2026, 12, 15)]
    llm = BudgetedProvider(FakeProvider(), daily_limit=2, today=lambda: today[0])
    await llm.complete("check", "s", "u")
    await llm.complete("check", "s", "u")
    with pytest.raises(BudgetExceeded):
        await llm.complete("check", "s", "u")
    today[0] = date(2026, 12, 16)
    assert await llm.complete("check", "s", "u") == "1.0"


def _message(text: str, stop_reason: str = "end_turn") -> dict:
    return {
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
        "content": [{"type": "text", "text": text}], "stop_reason": stop_reason, "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 5},
    }


def _provider(status: int, body: dict, seen: list | None = None) -> AnthropicProvider:
    """Real SDK client on a mock transport: no network, no key needed."""

    def handler(request: httpx2.Request) -> httpx2.Response:
        if seen is not None:
            seen.append(request)
        return httpx2.Response(status, json=body)

    client = anthropic.AsyncAnthropic(
        api_key="test-key", max_retries=0, http_client=httpx2.AsyncClient(transport=httpx2.MockTransport(handler))
    )
    return AnthropicProvider(api_key=None, model="claude-opus-5-5", client=client)


async def test_anthropic_provider_sends_model_fallbacks_and_returns_text():
    seen: list = []
    provider = _provider(200, _message("Hoi!"), seen)

    assert await provider.complete("answer", "Je bent een assistent.", "Wanneer open?") == "Hoi!"

    payload = json.loads(seen[0].content)
    assert seen[0].url.path == "/v1/messages"
    assert payload["model"] == "claude-opus-5-5"
    assert payload["system"] == "Je bent een assistent."
    assert payload["messages"] == [{"role": "user", "content": "Wanneer open?"}]
    assert payload["fallbacks"] == "default"
    assert "thinking" not in payload  # Opus 5.5: thinking cannot be disabled; effort is the control
    assert payload["output_config"]["effort"] == "low"
    assert "server-side-fallback-2026-07-01" in seen[0].headers["anthropic-beta"]


async def test_anthropic_refusal_raises_llm_refused():
    with pytest.raises(LLMRefused):
        await _provider(200, _message("", "refusal")).complete("answer", "s", "u")


async def test_anthropic_errors_raise_llm_unavailable():
    body = {"type": "error", "error": {"type": "authentication_error", "message": "bad key"}}
    with pytest.raises(LLMUnavailable):
        await _provider(401, body).complete("answer", "s", "u")


def test_make_provider_defaults_to_fake(monkeypatch):
    monkeypatch.setenv("SERVICE_TOKEN", "t")
    provider = make_provider(Settings(_env_file=None))
    assert isinstance(provider, BudgetedProvider)
    assert isinstance(provider.inner, FakeProvider)


def test_anthropic_provider_sets_a_client_timeout():
    provider = AnthropicProvider(api_key="test-key", model="claude-opus-5-5", timeout=12)
    assert provider.client.timeout == 12


# --- team runs: long texts, a structured review, and answers that were cut off ------------------------


async def test_team_steps_ask_for_a_schema_and_get_more_time():
    seen: list = []
    schema = {"type": "object", "properties": {"verdict": {"type": "string"}}, "required": ["verdict"], "additionalProperties": False}
    provider = _provider(200, _message('{"verdict": "approved"}'), seen)
    assert json.loads(await provider.complete("review", "s", "u", schema)) == {"verdict": "approved"}
    payload = json.loads(seen[0].content)
    assert payload["output_config"] == {"effort": "medium", "format": {"type": "json_schema", "schema": schema}}
    assert seen[0].extensions["timeout"]["read"] == 180
    assert "timeout" not in payload


@pytest.mark.parametrize("stop", ["max_tokens", "model_context_window_exceeded"])
async def test_a_cut_off_answer_is_never_returned_as_if_it_were_whole(stop):
    with pytest.raises(LLMCutOff):
        await _provider(200, _message("Een half antw", stop)).complete("make", "s", "u")
    assert issubclass(LLMCutOff, LLMUnavailable)  # so the chat hands off to a person, as for any other model failure


async def test_an_answer_that_missed_the_schema_is_a_failure():
    with pytest.raises(LLMUnavailable):
        await _provider(200, _message("", "schema_enforcement_failed")).complete("review", "s", "u", {"type": "object"})


async def test_team_runs_leave_a_part_of_the_daily_budget_to_the_live_chat():
    provider = BudgetedProvider(FakeProvider(), daily_limit=10, team_share=0.6)
    for _ in range(6):
        await provider.complete("think", "s", "u")
    with pytest.raises(BudgetExceeded):
        await provider.complete("make", "s", "u")
    for _ in range(4):
        await provider.complete("check", "s", "u")
    with pytest.raises(BudgetExceeded):
        await provider.complete("check", "s", "u")


async def test_a_busy_chat_day_stops_team_runs_first():
    provider = BudgetedProvider(FakeProvider(), daily_limit=10, team_share=0.6)
    for _ in range(6):
        await provider.complete("check", "s", "u")
    with pytest.raises(BudgetExceeded):
        await provider.complete("think", "s", "u")
    await provider.complete("check", "s", "u")
