"""Pure matching and planning for transaction rules; nothing here touches the database.

A rule's conditions and actions are the validated JSON the API stores (see ``schemas``).
Conditions look at a transaction's *original* values only, so the result never depends on
what other rules or the user did to it.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

_CENTS = Decimal("0.01")


@dataclass(frozen=True)
class Rule:
    id: int
    enabled: bool
    conditions: Sequence[Mapping[str, Any]]
    # Either ``{"fields": {...}}`` or ``{"split": [...]}``.
    actions: Mapping[str, Any]


@dataclass(frozen=True)
class Subject:
    """What rules see of a transaction."""

    merchant: str
    account: str
    amount: Decimal
    # A split rule may split it, and the amount it would split (its current amount).
    splittable: bool = False
    current_amount: Decimal = Decimal(0)


@dataclass(frozen=True)
class Split:
    rule_id: int
    parts: Sequence[Mapping[str, Any]]


@dataclass
class Plan:
    """What the rules do to one transaction.

    ``values`` maps a scalar field to its value and the id of the rule that sets it, ``tags``
    maps each tag to the first rule that adds it, ``split`` replaces both when a split rule
    applies, and ``blocked`` has the ids of matching rules that could not do everything
    because a split rule could not split the transaction.
    """

    values: dict[str, tuple[object, int]] = field(default_factory=dict)
    tags: dict[str, int] = field(default_factory=dict)
    split: Split | None = None
    blocked: set[int] = field(default_factory=set)


def _text(value: Any) -> str:
    return str(value).strip().casefold()


def _holds(condition: Mapping[str, Any], subject: Subject) -> bool:
    operator = condition["operator"]
    match condition["field"]:
        case "merchant":
            wanted = _text(condition["value"])
            if operator == "contains":
                return wanted in subject.merchant.casefold()
            return wanted == _text(subject.merchant)
        case "amount":
            amount = abs(subject.amount)
            if operator == "between":
                return Decimal(condition["min"]) <= amount <= Decimal(condition["max"])
            value = Decimal(condition["value"])
            return {"equals": amount == value, "at_least": amount >= value,
                    "at_most": amount <= value}[operator]
        case "account":
            return _text(condition["value"]) == _text(subject.account)
        case _:
            return condition["value"] == ("Expense" if subject.amount < 0 else "Income")


def matches(rule: Rule, subject: Subject) -> bool:
    """Whether every condition of ``rule`` holds for the transaction's original values."""
    return all(_holds(condition, subject) for condition in rule.conditions)


def split_amounts(total: Decimal, parts: Sequence[Mapping[str, Any]]) -> list[Decimal] | None:
    """The amount of each part of ``total``, or None if one would have the wrong sign.

    Every part but the last is its percent rounded to cents; the last, a remainder part or
    else the final percent part, takes what is left so that the amounts add up exactly.
    """
    amounts = [(total * Decimal(part["percent"]) / 100).quantize(_CENTS, ROUND_HALF_UP)
               for part in parts[:-1]]
    amounts.append(total - sum(amounts, Decimal(0)))
    if any(amount * total < 0 for amount in amounts):
        return None
    return amounts


def plan(rules: Sequence[Rule], subject: Subject) -> Plan:
    """What the enabled ``rules``, in order, do to a transaction.

    Each scalar field is set by the first matching rule that sets it, tags from every matching
    rule are added; hand edits are not considered, a rule sets every field it names. The first matching split rule that
    can split the transaction ends the plan: nothing else applies to it.
    """
    result = Plan()
    for rule in rules:
        if not rule.enabled or not matches(rule, subject):
            continue
        if "split" in rule.actions:
            parts = rule.actions["split"]
            if subject.splittable and split_amounts(subject.current_amount, parts) is not None:
                return Plan(split=Split(rule.id, parts))
            result.blocked.add(rule.id)
            continue
        for name, value in rule.actions["fields"].items():
            if name == "tags":
                for tag in value:
                    result.tags.setdefault(tag, rule.id)
            else:
                result.values.setdefault(name, (value, rule.id))
    return result
