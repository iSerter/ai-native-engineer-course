"""Who asks. This stands in for a real login."""

from typing import Literal

from pydantic import BaseModel, ConfigDict


class Person(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    name: str
    team: Literal["support", "management"]


MIA = Person(id="mia", name="Mia", team="support")
OMAR = Person(id="omar", name="Omar", team="management")

SESSIONS = {"demo-mia": MIA, "demo-omar": OMAR}
