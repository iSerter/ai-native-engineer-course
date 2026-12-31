"""The HTTP side. FastAPI checks what comes in, and tests can swap the model."""

from functools import cache
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, StringConstraints

from meridian.answer import Answer, answer
from meridian.envelope import Envelope, EnvelopeMiddleware, RequestRecord, Save
from meridian.model import AskModel, OllamaModel, SavedModel, Slowly
from meridian.orders import Order, load_orders
from meridian.people import SESSIONS, Person
from meridian.settings import Settings

ROOT = Path(__file__).parents[2]
CODES = {"done": 200, "nothing found": 200, "not allowed": 403, "failed": 502}


class Question(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


@cache
def get_orders() -> list[Order]:
    return load_orders(ROOT / "data" / "orders.csv")


def model_for(settings: Settings) -> AskModel:
    model: AskModel
    if settings.ollama_model:
        model = OllamaModel(settings.ollama_model)
    else:
        model = SavedModel(ROOT / "replies" / "queries.json")
    return Slowly(model, settings.slow_s) if settings.slow_s else model


def get_model(request: Request) -> AskModel:
    model: AskModel = request.app.state.model
    return model


def get_envelope(request: Request) -> Envelope:
    envelope: Envelope = request.scope["envelope"]
    return envelope


def get_person(
    session: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())],
    envelope: Annotated[Envelope, Depends(get_envelope)],
) -> Person:
    """The person comes from the session, and never from the body."""
    if person := SESSIONS.get(session.credentials):
        envelope.person = person.id
        return person
    raise HTTPException(401, "please sign in")


def print_record(record: RequestRecord) -> None:
    print(record.model_dump_json(), flush=True)


def create_app(settings: Settings, model: AskModel | None = None, save: Save = print_record) -> FastAPI:
    app = FastAPI(title="Meridian Agent Service")
    app.state.model = model or model_for(settings)
    app.add_middleware(EnvelopeMiddleware, deadline_s=settings.deadline_s, save=save)

    @app.post("/answers")
    async def create_answer(
        body: Question,
        response: Response,
        person: Annotated[Person, Depends(get_person)],
        orders: Annotated[list[Order], Depends(get_orders)],
        ask_model: Annotated[AskModel, Depends(get_model)],
        envelope: Annotated[Envelope, Depends(get_envelope)],
    ) -> Answer:
        result = await answer(body.question, person, orders, ask_model, envelope)
        envelope.outcome = result.status
        response.status_code = CODES[result.status]
        return result

    return app
