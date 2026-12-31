from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from meridian.app import create_app, get_orders
from meridian.envelope import RequestRecord
from meridian.model import AskModel
from meridian.orders import Order
from meridian.settings import Settings

type MakeClient = Callable[[AskModel], TestClient]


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
def settings(monkeypatch: pytest.MonkeyPatch) -> Settings:
    """The defaults, whatever this computer has in its environment or in .env."""
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)
    return Settings(_env_file=None)


@pytest.fixture
def orders() -> list[Order]:
    return get_orders()


@pytest.fixture
def records() -> list[RequestRecord]:
    return []


@pytest.fixture
def client(settings: Settings, records: list[RequestRecord]) -> TestClient:
    """Mia's page, with the saved replies."""
    return TestClient(create_app(settings, save=records.append), headers={"authorization": "Bearer demo-mia"})


@pytest.fixture
def client_with(settings: Settings, records: list[RequestRecord]) -> MakeClient:
    """Mia's page, with a model of your choice."""

    def make(model: AskModel) -> TestClient:
        app = create_app(settings, model, records.append)
        return TestClient(app, headers={"authorization": "Bearer demo-mia"}, raise_server_exceptions=False)

    return make
