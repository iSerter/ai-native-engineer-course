"""The orders of the lamp shop, September to November 2026."""

import csv
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, TypeAdapter

type Lamp = Literal["Arden", "Bell", "Corso", "Grove"]
type Reason = Literal["cracked shade", "too tall", "wrong item"]

EmptyIsNone = BeforeValidator(lambda value: None if value == "" else value)


class Order(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    order: int
    ordered: date
    lamp: Lamp
    price: Decimal
    unit_cost: Decimal  # what the shop paid for the lamp. Only for management.
    returned: Annotated[date | None, EmptyIsNone]
    reason: Annotated[Reason | None, EmptyIsNone]


def load_orders(file: Path) -> list[Order]:
    """Reads the file once, at the start. A bad row stops the service, and not the hundredth question."""
    with file.open(newline="") as lines:
        return TypeAdapter(list[Order]).validate_python(list(csv.DictReader(lines)))
