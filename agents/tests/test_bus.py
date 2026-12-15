import asyncio

import pytest

from blackdivision.core.bus import Bus, BusTimeout, Message, UnknownRecipient


async def test_request_returns_handler_result():
    bus = Bus()

    async def handler(msg: Message):
        return {"echo": msg.payload["x"], "type": msg.type}

    bus.subscribe("predictor", handler)
    result = await bus.request("commander", "predictor", "score", {"x": 1}, timeout=1)
    assert result == {"echo": 1, "type": "score"}


async def test_request_times_out():
    bus = Bus()

    async def slow(_msg: Message):
        await asyncio.sleep(0.2)
        return {}

    bus.subscribe("tracker", slow)
    with pytest.raises(BusTimeout):
        await bus.request("commander", "tracker", "ingest_chat", {}, timeout=0.05)


async def test_unknown_recipient_raises():
    with pytest.raises(UnknownRecipient):
        await Bus().request("commander", "nobody", "x", {}, timeout=1)


async def test_observers_see_every_message_and_their_errors_are_swallowed():
    bus = Bus()
    seen: list[str] = []

    async def handler(_msg: Message):
        return {"ok": True}

    async def observer(msg: Message):
        seen.append(f"{msg.sender}->{msg.recipient}:{msg.type}")

    async def broken(_msg: Message):
        raise RuntimeError("observer down")

    bus.subscribe("tracker", handler)
    bus.add_observer(observer)
    bus.add_observer(broken)

    await bus.request("commander", "tracker", "ingest_chat", {}, timeout=1)
    await bus.publish(Message(sender="tracker", recipient="commander", type="repeat_detected", payload={}))

    assert seen == ["commander->tracker:ingest_chat", "tracker->commander:repeat_detected"]


def test_settings_defaults(monkeypatch):
    from blackdivision.core.config import Settings

    monkeypatch.setenv("SERVICE_TOKEN", "t")
    s = Settings(_env_file=None)
    assert s.llm_provider == "fake"
    assert s.confidence_threshold == 0.7
    assert s.llm_daily_limit == 500
    assert s.anthropic_model == "claude-opus-5-5"
    assert s.business_language == "nl"


def test_settings_refuse_placeholder_token_outside_local(monkeypatch):
    import pytest
    from pydantic import ValidationError

    from blackdivision.core.config import Settings

    with pytest.raises(ValidationError):
        Settings(_env_file=None, service_token="change-me-service-token", environment="production")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, service_token="short", environment="production")
    assert Settings(_env_file=None, service_token="a1" * 20, environment="production").environment == "production"
    assert Settings(_env_file=None, service_token="change-me-service-token").environment == "local"


def test_timeouts_fit_inside_laravels_wait(monkeypatch):
    from blackdivision.core.config import Settings

    s = Settings(_env_file=None, service_token="t")
    # one bus hop (with the model check) must fit in the Laravel timeout, with room for the answer call
    assert s.llm_timeout < s.bus_timeout
    assert s.bus_timeout + s.llm_timeout <= 45
