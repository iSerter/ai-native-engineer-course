"""A slow day, ten times faster than in real life: the page gives up after 1 second, and the model needs 5.

uv run python demo/slow_day.py
"""

import asyncio
import json
import socket
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx2
import uvicorn

from meridian.app import ROOT, create_app
from meridian.envelope import RequestRecord
from meridian.model import AskModel, InThread
from meridian.settings import Settings

SLOW = "How much money did we refund for lamps that came back in November?"
QUICK = "How many lamps came back in November?"
REPLIES = {one["question"]: one["reply"] for one in json.loads(Path(ROOT / "replies/queries.json").read_text())["replies"]}


class SlowModel:
    """Counts the calls that are still running."""

    def __init__(self) -> None:
        self.running = 0

    async def __call__(self, question: str) -> object:
        self.running += 1
        try:
            await asyncio.sleep(5)
            return REPLIES[question]
        finally:
            self.running -= 1


def old_client(question: str) -> object:
    """A client without async. Only one of the two questions is slow."""
    if question == SLOW:
        time.sleep(3)
    return REPLIES[question]


@asynccontextmanager
async def meridian(model: AskModel, records: list[RequestRecord]) -> AsyncIterator[str]:
    """The real server, but in its own thread, so that a blocked server can't block the pages too."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    app = create_app(Settings(deadline_s=0.9), model, records.append)
    server = uvicorn.Server(uvicorn.Config(app, port=port, log_level="critical", lifespan="off"))
    thread = asyncio.create_task(asyncio.to_thread(server.run))
    while not server.started:
        await asyncio.sleep(0.02)
    try:
        yield f"http://127.0.0.1:{port}"
    finally:
        server.should_exit = server.force_exit = True
        await thread


async def ask(url: str, person: str, question: str, patience: float) -> str:
    async with httpx2.AsyncClient(timeout=patience, headers={"authorization": f"Bearer demo-{person}"}) as page:
        try:
            body = (await page.post(f"{url}/answers", json={"question": question})).json()
        except httpx2.TimeoutException:
            return "(page gave up)"
    return str(body.get("text") or body["status"])


async def three_tries() -> None:
    model, records = SlowModel(), list[RequestRecord]()
    async with meridian(model, records) as url:
        seen = [await ask(url, "mia", SLOW, patience=1) for _ in range(3)]
        await asyncio.sleep(0.1)
        print("Mia asks three times, and the model is slow")
        print("  Mia sees:                 ", ", ".join(seen))
        print("  model calls still running:", model.running)
        print("  records:                  ", ", ".join(one.outcome for one in records) or "none")


async def two_people() -> None:
    records: list[RequestRecord] = []
    async with meridian(InThread(old_client), records) as url:
        mia = asyncio.create_task(ask(url, "mia", SLOW, patience=10))
        await asyncio.sleep(0.2)
        started = time.perf_counter()
        seen = await ask(url, "omar", QUICK, patience=10)
        waited = time.perf_counter() - started
        await mia
        print("\nMia's call uses a client without async, and Omar asks something quick")
        print(f"  Omar sees:                 {seen}, after {waited:.1f} s")
        print("  Omar's record says:       ", ", ".join(f"{one.total_ms} ms" for one in records if one.person == "omar") or "none")
        print(f"  Mia sees:                  {mia.result()}")


async def main() -> None:
    await three_tries()
    await two_people()


asyncio.run(main())
