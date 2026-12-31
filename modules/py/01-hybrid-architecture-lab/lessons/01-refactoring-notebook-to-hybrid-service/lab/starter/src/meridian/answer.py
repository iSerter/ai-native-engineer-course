"""From a question to an answer: the model reads the question, and code does the rest."""

from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel

from meridian.model import AskModel
from meridian.numbers import Number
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
    # TODO 2: the measures in ONLY_MANAGEMENT are for the team "management". Everybody may see the others.
    raise NotImplementedError("TODO 2")


async def answer(question: str, person: Person, orders: Sequence[Order], ask_model: AskModel) -> Answer:
    # TODO 4: put it together.
    #   - Ask the model, and check its reply with Query.model_validate(). If either fails, the status is "failed".
    #   - Without a measure, it is "nothing found". Pass on what the model wrote in not_covered.
    #   - Check may_see() before you count anything. If the person may not see it, it is "not allowed".
    #   - Otherwise it is "done", with sentence(), read_as() and numbers_for().
    raise NotImplementedError("TODO 4")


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
