import asyncio
import contextlib
import time

import pytest
from fastapi.testclient import TestClient
from starlette.types import Message, Receive, Scope, Send

from meridian.envelope import Envelope, EnvelopeMiddleware, RequestRecord
from meridian.model import InThread
from tests.conftest import MakeClient, Says
from tests.queries import reply

HOW_MANY = {"question": "How many lamps came back in November?"}


def test_2_only_the_first_ending_counts(records: list[RequestRecord]) -> None:
    envelope = Envelope(records.append)
    envelope.enter("model")
    envelope.end("too late")
    envelope.end("done")
    [record] = records
    assert (record.id, record.stage, record.outcome) == (envelope.id, "model", "too late")
    assert set(record.ms) == {"input", "model"}


def test_2_the_page_and_the_record_have_the_same_id(client: TestClient, records: list[RequestRecord]) -> None:
    response = client.post("/answers", json=HOW_MANY)
    [record] = records
    assert response.headers["x-request-id"] == str(record.id)
    assert (record.person, record.stage, record.outcome) == ("mia", "numbers", "done")


def test_2_requests_that_never_reach_our_code_have_a_record_too(
    client: TestClient, records: list[RequestRecord]
) -> None:
    client.post("/answers", json=HOW_MANY, headers={"authorization": "Bearer nobody"})
    client.post("/answers", json={"question": ""})
    client.get("/nothing-here")
    assert [one.outcome for one in records] == ["not signed in", "bad request", "bad request"]


def test_2_a_failed_model_leaves_the_kind_of_the_error_and_not_its_text(
    client_with: MakeClient, records: list[RequestRecord]
) -> None:
    client_with(Says(ConnectionError("http://10.0.0.7 refused Mia's question"))).post("/answers", json=HOW_MANY)
    [record] = records
    assert (record.stage, record.outcome, record.problem) == ("model", "failed", "ConnectionError")
    assert "Mia's" not in record.model_dump_json()


def test_2_our_own_bug_has_a_record_too(
    client_with: MakeClient, records: list[RequestRecord], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("meridian.answer.read_as", lambda *_: 1 / 0)
    response = client_with(Says(reply(measure="orders"))).post("/answers", json=HOW_MANY)
    [record] = records
    assert (response.status_code, response.json()["id"]) == (500, str(record.id))
    assert (record.outcome, record.problem) == ("error", "ZeroDivisionError")


class Page:
    """Talks to the middleware as a server would, so that a test can close the page."""

    def __init__(self, leaves_after: float = 60) -> None:
        self.leaves_after = leaves_after
        self.sent: list[Message] = []
        self.asked = False
        self.answered = asyncio.Event()

    async def receive(self) -> Message:
        if not self.asked:
            self.asked = True
            return {"type": "http.request", "body": b"", "more_body": False}
        # A real server also says "disconnect" when the answer is complete.
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(self.answered.wait(), self.leaves_after)
        return {"type": "http.disconnect"}

    async def send(self, message: Message) -> None:
        self.sent.append(message)
        if message["type"] == "http.response.body" and not message.get("more_body"):
            self.answered.set()

    async def visit(self, middleware: EnvelopeMiddleware) -> float:
        """Returns how long the page's request took."""
        started = time.perf_counter()
        # If the middleware never comes back, the test should fail and not hang.
        await asyncio.wait_for(middleware({"type": "http"}, self.receive, self.send), 2)
        return time.perf_counter() - started


class Work:
    """Stands in for our app. It needs 1 second, and may ignore that it should stop."""

    def __init__(self, stubborn: bool = False) -> None:
        self.stubborn = stubborn
        self.state = "not started"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        self.state = "running"
        until = time.perf_counter() + 1
        while (left := until - time.perf_counter()) > 0:
            try:
                await asyncio.sleep(left)
            except asyncio.CancelledError:
                if not self.stubborn:
                    self.state = "stopped"
                    raise
        self.state = "finished"
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"{}"})


@pytest.mark.parametrize("stubborn", [False, True])
def test_3_the_deadline_ends_the_request_even_if_the_work_goes_on(records: list[RequestRecord], stubborn: bool) -> None:
    async def scenario() -> tuple[float, Page, Work]:
        page, work = Page(), Work(stubborn)
        took = await page.visit(EnvelopeMiddleware(work, 0.1, records.append))
        await asyncio.sleep(1.1)  # a stubborn answer comes now, and nobody may see it
        return took, page, work

    took, page, work = asyncio.run(scenario())
    assert took < 0.5
    assert [one.outcome for one in records] == ["too late"]
    assert [one.get("status") for one in page.sent] == [504, None]
    assert work.state == ("finished" if stubborn else "stopped")


def test_3_the_work_stops_when_the_page_has_gone(records: list[RequestRecord]) -> None:
    async def scenario() -> tuple[float, Page, Work]:
        page, work = Page(leaves_after=0.1), Work()
        took = await page.visit(EnvelopeMiddleware(work, 5, records.append))
        await asyncio.sleep(0.01)
        return took, page, work

    took, page, work = asyncio.run(scenario())
    assert took < 0.5
    assert [one.outcome for one in records] == ["cancelled"]
    assert (page.sent, work.state) == ([], "stopped")


def test_what_fastapi_does_after_the_answer_is_not_cut_off(records: list[RequestRecord]) -> None:
    """Background tasks, for example, and the code after a `yield` in a dependency."""
    done = []

    async def app(scope: Scope, receive: Receive, send: Send) -> None:
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"{}"})
        await asyncio.sleep(0.2)
        done.append("cleaned up")

    asyncio.run(Page().visit(EnvelopeMiddleware(app, 0.1, records.append)))
    assert done == ["cleaned up"]


def test_4_a_client_without_async_keeps_nobody_else_waiting() -> None:
    def old_client(question: str) -> str:
        time.sleep(0.5)
        return "slow"

    async def scenario() -> float:
        started = time.perf_counter()
        slow = asyncio.create_task(InThread(old_client)("?"))
        await asyncio.sleep(0.01)
        waited = time.perf_counter() - started
        assert await slow == "slow"
        return waited

    assert asyncio.run(scenario()) < 0.3
