from decimal import Decimal

import pytest

from meridian.numbers import numbers_for
from meridian.orders import Order
from tests.queries import query


@pytest.mark.parametrize(
    ("fields", "shown"),
    [
        ({"measure": "orders"}, "240"),
        ({"measure": "returns", "month": "2026-11"}, "22"),
        ({"measure": "refunds", "month": "2026-11"}, "$2,373.00"),
        ({"measure": "sales", "month": "2026-11"}, "$7,816.00"),
        ({"measure": "cost_of_returns", "month": "2026-11", "lamp": "Arden"}, "$77.00"),
        ({"measure": "return_rate", "lamp": "Grove"}, "33.3% (19 of 57)"),
        ({"measure": "returns", "month": "2026-09", "lamp": "Arden", "reason": "too tall"}, "0"),
    ],
)
def test_3_one_number(orders: list[Order], fields: dict[str, str], shown: str) -> None:
    [number] = numbers_for(query(**fields), orders)
    assert (number.label, number.shown) == ("total", shown)


def test_3_groups_come_highest_first(orders: list[Order]) -> None:
    numbers = numbers_for(query(measure="return_rate", by="lamp"), orders)
    assert [(one.label, one.shown) for one in numbers] == [
        ("Grove", "33.3% (19 of 57)"),
        ("Bell", "13.9% (10 of 72)"),
        ("Corso", "11.9% (5 of 42)"),
        ("Arden", "5.8% (4 of 69)"),
    ]


def test_3_returns_count_when_the_lamp_came_back(orders: list[Order]) -> None:
    """Some of the lamps that came back in November were ordered in October."""
    [number] = numbers_for(query(measure="returns", month="2026-11"), orders)
    ordered = {one.ordered.month for one in orders if one.order in number.orders}
    assert ordered == {10, 11}


def test_3_every_number_names_its_orders(orders: list[Order]) -> None:
    [number] = numbers_for(query(measure="refunds", month="2026-11"), orders)
    behind = [one.price for one in orders if one.order in number.orders]
    assert len(behind) == 22
    assert sum(behind, Decimal(0)) == number.value


def test_3_groups_add_up_to_the_total(orders: list[Order]) -> None:
    [total] = numbers_for(query(measure="refunds"), orders)
    for by in ("lamp", "reason", "month"):
        assert sum(one.value for one in numbers_for(query(measure="refunds", by=by), orders)) == total.value
