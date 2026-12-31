import pytest
from pydantic import ValidationError

from meridian.query import Query
from tests.queries import query, reply


@pytest.mark.parametrize("fields", [{"reason": "too tall"}, {"by": "reason"}])
@pytest.mark.parametrize("measure", ["orders", "sales", "return_rate"])
def test_1_only_returns_have_a_reason(measure: str, fields: dict[str, str]) -> None:
    with pytest.raises(ValidationError, match="reason"):
        query(measure=measure, **fields)


def test_returns_can_be_split_by_reason() -> None:
    assert query(measure="returns", by="reason").by == "reason"


@pytest.mark.parametrize(
    "wrong",
    [
        "22 lamps came back",
        {"measure": "returns"},
        reply(measure="profit"),
        reply(measure="returns", lamp="Halo"),
        reply(measure="returns", answer=22),
    ],
)
def test_anything_else_is_refused(wrong: object) -> None:
    with pytest.raises(ValidationError):
        Query.model_validate(wrong)
