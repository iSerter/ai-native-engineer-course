"""Counts and adds up. No model in here."""

from collections import defaultdict
from collections.abc import Sequence
from decimal import Decimal

from pydantic import BaseModel

from meridian.orders import Order
from meridian.query import ABOUT_RETURNS, Measure, Query


class Number(BaseModel):
    label: str
    value: Decimal
    shown: str
    orders: list[int]  # the orders behind the number, so that anybody can check it


def numbers_for(query: Query, orders: Sequence[Order]) -> list[Number]:
    """One number for each group, the highest first."""
    if query.measure is None:
        return []
    groups: dict[str, list[Order]] = defaultdict(list)
    for order in orders:
        if belongs(query, order):
            groups[label_of(query, order)].append(order)
    if query.by is None and not groups:
        groups["total"] = []
    numbers = [number_of(query.measure, label, group) for label, group in groups.items()]
    return sorted(numbers, key=lambda number: (-number.value, number.label))


def month_of(query: Query, order: Order) -> str | None:
    """Returns count in the month when the lamp came back. Everything else counts in the month of the order."""
    day = order.returned if query.measure in ABOUT_RETURNS else order.ordered
    return f"{day:%Y-%m}" if day else None


def belongs(query: Query, order: Order) -> bool:
    return (
        (query.measure not in ABOUT_RETURNS or order.returned is not None)
        and query.lamp in (None, order.lamp)
        and query.reason in (None, order.reason)
        and query.month in (None, month_of(query, order))
    )


def label_of(query: Query, order: Order) -> str:
    match query.by:
        case "lamp":
            return order.lamp
        case "reason":
            return order.reason or "no reason"
        case "month":
            return month_of(query, order) or "no month"
        case None:
            return "total"


def number_of(measure: Measure, label: str, group: Sequence[Order]) -> Number:
    match measure:
        case "orders" | "returns":
            value, shown = Decimal(len(group)), f"{len(group)}"
        case "sales" | "refunds":
            value = sum((order.price for order in group), Decimal(0))
            shown = f"${value:,.2f}"
        case "cost_of_returns":
            value = sum((order.unit_cost for order in group), Decimal(0))
            shown = f"${value:,.2f}"
        case "return_rate":
            back = [order for order in group if order.returned]
            value = Decimal(len(back)) / len(group) if group else Decimal(0)
            shown = f"{value:.1%} ({len(back)} of {len(group)})"
    return Number(label=label, value=value, shown=shown, orders=[order.order for order in group])
