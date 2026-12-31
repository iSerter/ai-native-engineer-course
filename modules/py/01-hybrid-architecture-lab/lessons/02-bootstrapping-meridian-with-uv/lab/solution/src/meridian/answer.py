"""From a question to an answer: the model reads the question, and code does the rest."""

from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel, ValidationError

from meridian.envelope import Envelope
from meridian.model import AskModel
from meridian.numbers import Number, numbers_for
from meridian.orders import Order
from meridian.people import Person
from meridian.query import ABOUT_RETURNS, Measure, Query

ONLY_MANAGEMENT: frozenset[Measure] = frozenset({"cost_of_returns"})

NAMES: dict[Measure, str] = {
    "orders": "Orders",
    "returns": "Returns",
    "sales": "Sales",
    "refunds": "Refunds",
    "cost_of_returns": "What the returned lamps cost us",
    "return_rate": "Return rate",
}
MONTHS = {"2026-09": "September 2026", "2026-10": "October 2026", "2026-11": "November 2026"}


class Answer(BaseModel):
    status: Literal["done", "nothing found", "not allowed", "failed"]
    text: str
    read_as: str | None = None  # how the question was read, so that a wrong reading is visible
    numbers: list[Number] = []
    not_covered: str | None = None


def may_see(person: Person, query: Query) -> bool:
    return query.measure not in ONLY_MANAGEMENT or person.team == "management"


async def answer(
    question: str, person: Person, orders: Sequence[Order], ask_model: AskModel, envelope: Envelope
) -> Answer:
    # The model: the only step that has to understand language
    envelope.enter("model")
    try:
        reply = await ask_model(question)
    except Exception as error:
        envelope.problem = type(error).__name__
        return Answer(status="failed", text="The model doesn't answer right now. Please try again.")

    # After the model: rights, numbers and words are up to code
    envelope.enter("validation")
    try:
        query = Query.model_validate(reply)
    except ValidationError as error:
        envelope.problem = type(error).__name__
        return Answer(status="failed", text="I couldn't read the question. Please ask it in other words.")
    if query.measure is None:
        return Answer(status="nothing found", text="The orders can't answer that.", not_covered=query.not_covered)
    if not may_see(person, query):
        return Answer(status="not allowed", text="Only management can see what a lamp costs us.")
    envelope.enter("numbers")
    numbers = numbers_for(query, orders)
    return Answer(
        status="done",
        text=sentence(numbers),
        read_as=read_as(query, query.measure),
        numbers=numbers,
        not_covered=query.not_covered,
    )


def sentence(numbers: Sequence[Number]) -> str:
    if len(numbers) == 1 and numbers[0].label == "total":
        return numbers[0].shown
    return ", ".join(f"{MONTHS.get(number.label, number.label)}: {number.shown}" for number in numbers) or "0"


def read_as(query: Query, measure: Measure) -> str:
    """Written by code from the query, so it always says what was really counted."""
    day = "the lamp came back" if measure in ABOUT_RETURNS else "it was ordered"
    parts = [
        NAMES[measure],
        f"only {query.lamp}" if query.lamp else "all lamps",
        f"only “{query.reason}”" if query.reason else None,
        f"{MONTHS[query.month] if query.month else 'September to November 2026'}, by the day {day}",
        f"for each {query.by}" if query.by else None,
    ]
    return " · ".join(part for part in parts if part)
