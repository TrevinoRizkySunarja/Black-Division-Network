"""In-process message bus: how the agents talk to each other.

Every message is shown to observers (used to mirror the conversation to Laravel's
activity log). request() is request/reply with a timeout, so the chat path behaves
like a pipeline and stays testable.
"""

import asyncio
import logging
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

log = logging.getLogger(__name__)


class BusTimeout(Exception):
    pass


class UnknownRecipient(Exception):
    pass


@dataclass
class Message:
    sender: str
    recipient: str
    type: str
    payload: dict
    id: str = field(default_factory=lambda: uuid.uuid4().hex)
    reply_to: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


Handler = Callable[[Message], Awaitable[dict | None]]
Observer = Callable[[Message], Awaitable[None]]


class Bus:
    def __init__(self) -> None:
        self._handlers: dict[str, Handler] = {}
        self._observers: list[Observer] = []

    def subscribe(self, agent: str, handler: Handler) -> None:
        self._handlers[agent] = handler

    def add_observer(self, fn: Observer) -> None:
        self._observers.append(fn)

    async def _notify(self, msg: Message) -> None:
        for observer in self._observers:
            try:
                await observer(msg)
            except Exception:  # observers must never break the agents
                log.exception("bus observer failed")

    async def publish(self, msg: Message) -> None:
        """Fire and forget: deliver to the recipient if it listens; never raises."""
        await self._notify(msg)
        handler = self._handlers.get(msg.recipient)
        if handler is not None:
            try:
                await handler(msg)
            except Exception:
                log.exception("handler for %s failed on %s", msg.recipient, msg.type)

    async def request(self, sender: str, recipient: str, type: str, payload: dict, timeout: float) -> dict:
        handler = self._handlers.get(recipient)
        if handler is None:
            raise UnknownRecipient(recipient)
        msg = Message(sender=sender, recipient=recipient, type=type, payload=payload)
        await self._notify(msg)
        try:
            result = await asyncio.wait_for(handler(msg), timeout=timeout)
        except TimeoutError as exc:
            raise BusTimeout(f"{recipient} did not answer {type} within {timeout}s") from exc
        return result or {}
