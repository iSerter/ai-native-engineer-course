from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient

from meridian.app import app, get_model, get_orders
from meridian.model import AskModel
from meridian.orders import Order


class Says:
    """A model that always gives the same reply, or fails with the same error. It counts its calls."""

    def __init__(self, reply: object) -> None:
        self.reply = reply
        self.calls = 0

    async def __call__(self, question: str) -> object:
        self.calls += 1
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


@pytest.fixture
def orders() -> list[Order]:
    return get_orders()


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app, headers={"authorization": "Bearer demo-mia"}) as one:
        yield one
    app.dependency_overrides.clear()


@pytest.fixture
def use_model() -> Callable[[AskModel], None]:
    def use(model: AskModel) -> None:
        app.dependency_overrides[get_model] = lambda: model

    return use
