"""Ways to ask a model. Each one takes a question and returns something that nobody has checked yet."""

import asyncio
import json
from collections.abc import Callable
from pathlib import Path
from typing import Protocol

import httpx2

from meridian.query import INSTRUCTIONS, Query


class AskModel(Protocol):
    async def __call__(self, question: str) -> object: ...


class SavedModel:
    """Replies that a real model gave once. Free, and the same every time."""

    def __init__(self, file: Path) -> None:
        saved = json.loads(file.read_text())
        self.replies: dict[str, object] = {one["question"]: one["reply"] for one in saved["replies"]}

    async def __call__(self, question: str) -> object:
        if question not in self.replies:
            raise LookupError("there is no saved reply for this question")
        return self.replies[question]


class Slowly:
    """The same model on a bad day."""

    def __init__(self, ask_model: AskModel, seconds: float) -> None:
        self.ask_model = ask_model
        self.seconds = seconds

    async def __call__(self, question: str) -> object:
        await asyncio.sleep(self.seconds)
        return await self.ask_model(question)


class InThread:
    """For a client without async, such as an old library. It gets a thread, so that nobody else has to wait for it."""

    def __init__(self, ask: Callable[[str], object]) -> None:
        self.ask = ask

    async def __call__(self, question: str) -> object:
        # TODO 4: give the call a thread of its own, with asyncio.to_thread().
        return self.ask(question)


class OllamaModel:
    """A local model in Ollama. Module 2 turns this into a client for any provider."""

    def __init__(self, model: str, url: str = "http://127.0.0.1:11434") -> None:
        self.model = model
        self.url = url

    async def __call__(self, question: str) -> object:
        body = {
            "model": self.model,
            "stream": False,
            "format": Query.model_json_schema(),
            "options": {"temperature": 0},
            "messages": [
                {"role": "system", "content": INSTRUCTIONS},
                {"role": "user", "content": f"Question: {question}"},
            ],
        }
        async with httpx2.AsyncClient(timeout=60) as client:
            response = await client.post(f"{self.url}/api/chat", json=body)
        response.raise_for_status()
        reply: object = json.loads(response.json()["message"]["content"])
        return reply
