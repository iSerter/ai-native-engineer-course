"""The HTTP side. FastAPI checks what comes in, and tests can swap the model."""

import os
from functools import cache
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, StringConstraints

from meridian.answer import Answer, answer
from meridian.model import AskModel, OllamaModel, SavedModel
from meridian.orders import Order, load_orders
from meridian.people import SESSIONS, Person

ROOT = Path(__file__).parents[2]
CODES = {"done": 200, "nothing found": 200, "not allowed": 403, "failed": 502}


class Question(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


@cache
def get_orders() -> list[Order]:
    return load_orders(ROOT / "data" / "orders.csv")


@cache
def get_model() -> AskModel:
    if name := os.environ.get("OLLAMA_MODEL"):
        return OllamaModel(name)
    return SavedModel(ROOT / "replies" / "queries.json")


def get_person(session: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())]) -> Person:
    """The person comes from the session, and never from the body."""
    if person := SESSIONS.get(session.credentials):
        return person
    raise HTTPException(401, "please sign in")


app = FastAPI(title="Meridian Agent Service")


@app.post("/answers")
async def create_answer(
    body: Question,
    response: Response,
    person: Annotated[Person, Depends(get_person)],
    orders: Annotated[list[Order], Depends(get_orders)],
    ask_model: Annotated[AskModel, Depends(get_model)],
) -> Answer:
    result = await answer(body.question, person, orders, ask_model)
    response.status_code = CODES[result.status]
    return result
