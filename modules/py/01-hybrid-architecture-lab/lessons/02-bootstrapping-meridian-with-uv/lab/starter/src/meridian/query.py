"""What the model may say: a query, and never a number."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from meridian.orders import Lamp, Reason

type Measure = Literal["orders", "returns", "sales", "refunds", "cost_of_returns", "return_rate"]
type Month = Literal["2026-09", "2026-10", "2026-11"]

ABOUT_RETURNS: frozenset[Measure] = frozenset({"returns", "refunds", "cost_of_returns"})

INSTRUCTIONS = """\
You turn a question about a lamp shop's orders into a query. Don't answer the question.

Measures:
- orders: how many lamps were ordered
- returns: how many lamps came back
- sales: the prices of the ordered lamps, added up
- refunds: the prices of the lamps that came back, added up
- cost_of_returns: what the shop itself paid for the lamps that came back
- return_rate: the share of the ordered lamps that came back

With "by", the answer lists one number for each lamp, reason or month, the highest first. \
So it also covers questions such as "which one has the most".

The orders are from September to November 2026. Today is 1 December 2026."""


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    measure: Measure | None = Field(description="What to count or add up. null if none of the measures helps.")
    lamp: Lamp | None = Field(description="Only this lamp, or null for all.")
    reason: Reason | None = Field(description="Only returns with this reason, or null for all.")
    month: Month | None = Field(description="Only this month, or null for all three.")
    by: Literal["lamp", "reason", "month"] | None = Field(description="null for one number in total.")
    not_covered: str | None = Field(
        description="The part of the question that this query can't answer, in a few words. null if it covers all of it."
    )

    @model_validator(mode="after")
    def reasons_belong_to_returns(self) -> Self:
        """Our JSON Schema doesn't include this rule: a lamp that stayed with its customer has no reason."""
        if (self.reason or self.by == "reason") and self.measure not in ABOUT_RETURNS:
            raise ValueError(f"{self.measure} can't be split by the reason of a return")
        return self
