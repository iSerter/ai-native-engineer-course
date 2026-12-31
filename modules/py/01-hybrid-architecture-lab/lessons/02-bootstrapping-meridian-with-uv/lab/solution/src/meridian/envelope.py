"""Travels with one request from start to end: who asks, how long it may take, and how it ended."""

import asyncio
import json
from collections.abc import Callable
from time import perf_counter
from typing import Any, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict
from starlette.types import ASGIApp, Message, Receive, Scope, Send

type Stage = Literal["input", "model", "validation", "numbers"]
type Outcome = Literal[
    "done", "nothing found", "not allowed", "failed",  # the answer's own status
    "not signed in", "bad request", "error",
    "too late", "cancelled",
]  # fmt: skip


class RequestRecord(BaseModel):
    """One line in the log. It holds no question and no answer."""

    model_config = ConfigDict(frozen=True)

    id: UUID
    person: str | None
    stage: Stage
    outcome: Outcome
    problem: str | None  # the kind of an error, never its text
    ms: dict[Stage, int]
    total_ms: int


type Save = Callable[[RequestRecord], None]


class Envelope:
    def __init__(self, save: Save) -> None:
        self.id = uuid4()
        self.person: str | None = None
        self.stage: Stage = "input"
        self.outcome: Outcome | None = None  # our own code knows more than the status code
        self.problem: str | None = None
        self.ended = False
        self._save = save
        self._ms: dict[Stage, float] = {}
        self._started = self._entered = perf_counter()

    def enter(self, stage: Stage) -> None:
        self._measure()
        self.stage = stage

    def end(self, outcome: Outcome) -> None:
        """Every request ends once. Only the first ending counts."""
        if self.ended:
            return
        self.ended = True
        self._measure()
        self._save(
            RequestRecord(
                id=self.id,
                person=self.person,
                stage=self.stage,
                outcome=outcome,
                problem=self.problem,
                ms={stage: round(ms) for stage, ms in self._ms.items()},
                total_ms=round((perf_counter() - self._started) * 1000),
            )
        )

    def _measure(self) -> None:
        now = perf_counter()
        self._ms[self.stage] = self._ms.get(self.stage, 0) + (now - self._entered) * 1000
        self._entered = now


class EnvelopeMiddleware:
    """Puts every request into an envelope, also those that FastAPI refuses before they reach our code."""

    def __init__(self, app: ASGIApp, deadline_s: float, save: Save) -> None:
        self.app = app
        self.deadline_s = deadline_s
        self.save = save
        self.leftovers: set[asyncio.Task[None]] = set()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        envelope = scope["envelope"] = Envelope(self.save)
        inbox: asyncio.Queue[Message] = asyncio.Queue(maxsize=1)
        code = 0

        async def listen() -> None:
            """Hands the request on, and returns when the page has gone."""
            while (message := await receive())["type"] != "http.disconnect":
                await inbox.put(message)

        async def reply(message: Message) -> None:
            nonlocal code
            if envelope.ended:
                return  # somebody else has answered already
            if message["type"] == "http.response.start":
                code = message["status"]
                message["headers"] = [*message.get("headers", []), (b"x-request-id", str(envelope.id).encode())]
            elif not message.get("more_body"):
                envelope.end(envelope.outcome or outcome_of(code))
            await send(message)

        work = asyncio.create_task(self._work(scope, inbox.get, reply))
        page = asyncio.create_task(listen())
        try:
            # wait() returns at the deadline. It doesn't ask the work first, as asyncio.timeout() does.
            await asyncio.wait({work, page}, timeout=self.deadline_s, return_when=asyncio.FIRST_COMPLETED)
            if work.done() or envelope.ended:
                # After the answer, FastAPI may still clean up. An unexpected error goes on to the server's log.
                await work
            else:
                outcome: Outcome = "cancelled" if page.done() else "too late"
                envelope.end(outcome)
                if outcome == "too late" and not code:
                    await send_json(send, 504, {"id": str(envelope.id), "status": outcome})
        except Exception as error:
            envelope.problem = type(error).__name__
            envelope.end("error")
            if not code:
                await send_json(send, 500, {"id": str(envelope.id), "status": "error"})
            raise
        except asyncio.CancelledError:  # the server itself is stopping
            envelope.end("cancelled")
            raise
        finally:
            page.cancel()
            self._stop(work)

    async def _work(self, scope: Scope, receive: Receive, send: Send) -> None:
        await self.app(scope, receive, send)

    def _stop(self, work: asyncio.Task[None]) -> None:
        """Asks the work to stop, and doesn't wait for it. The set keeps the task alive until it has ended."""
        if work.done():
            return
        self.leftovers.add(work)
        work.add_done_callback(self.leftovers.discard)
        work.add_done_callback(lambda task: task.cancelled() or task.exception())
        work.cancel()


def outcome_of(code: int) -> Outcome:
    if code == 401:
        return "not signed in"
    return "bad request" if 400 <= code < 500 else "done" if code < 400 else "error"


async def send_json(send: Send, code: int, body: dict[str, Any]) -> None:
    content = json.dumps(body).encode()
    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(content)).encode())]
    headers.append((b"x-request-id", str(body["id"]).encode()))
    await send({"type": "http.response.start", "status": code, "headers": headers})
    await send({"type": "http.response.body", "body": content})
