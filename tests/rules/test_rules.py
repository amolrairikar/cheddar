"""Matching, ordering and split amounts of transaction rules, without a database."""

from decimal import Decimal

import pytest
import rules
from rules import Rule, Subject


def subject(merchant="STARBUCKS #4412", account="Chase 1234", amount="-6.75", **kwargs):
    return Subject(merchant, account, Decimal(amount), current_amount=Decimal(amount), **kwargs)


def rule(rule_id=1, conditions=(), fields=None, split=None, enabled=True):
    actions = {"split": split} if split is not None else {"fields": fields or {"category": "A"}}
    return Rule(rule_id, enabled, conditions or [{"field": "merchant", "operator": "contains",
                                                 "value": "starbucks"}], actions)


def holds(condition, **kwargs):
    return rules.matches(Rule(1, True, [condition], {"fields": {}}), subject(**kwargs))


# ---- matching ----

@pytest.mark.parametrize(("operator", "value", "expected"), [
    ("contains", "starbucks", True), ("contains", " BUCKS # ", True), ("contains", "bucks  #", False), ("contains", "tarb", True),
    ("contains", "nope", False), ("equals", "starbucks #4412", True),
    ("equals", "  Starbucks #4412 ", True), ("equals", "starbucks", False)])
def test_merchant(operator, value, expected):
    assert holds({"field": "merchant", "operator": operator, "value": value}) is expected


def test_merchant_ignores_case_in_both_directions():
    assert holds({"field": "merchant", "operator": "contains", "value": "ÉCOLE"}, merchant="école")
    assert holds({"field": "merchant", "operator": "equals", "value": "straße"}, merchant="STRASSE")


@pytest.mark.parametrize(("condition", "amount", "expected"), [
    ({"operator": "equals", "value": "6.75"}, "-6.75", True),
    ({"operator": "equals", "value": "6.75"}, "6.75", True),
    ({"operator": "equals", "value": "6.7"}, "-6.75", False),
    ({"operator": "at_least", "value": "6.75"}, "-6.75", True),
    ({"operator": "at_least", "value": "6.76"}, "-6.75", False),
    ({"operator": "at_most", "value": "6.75"}, "-6.75", True),
    ({"operator": "at_most", "value": "6.74"}, "-6.75", False),
    ({"operator": "between", "min": "5", "max": "10"}, "-6.75", True),
    ({"operator": "between", "min": "5", "max": "10"}, "-5", True),
    ({"operator": "between", "min": "5", "max": "10"}, "10.00", True),
    ({"operator": "between", "min": "5", "max": "10"}, "-10.01", False),
    ({"operator": "between", "min": "5", "max": "10"}, "-4.99", False)])
def test_amount(condition, amount, expected):
    assert holds({"field": "amount", **condition}, amount=amount) is expected


def test_account_ignores_case():
    assert holds({"field": "account", "operator": "is", "value": "chase 1234"})
    assert not holds({"field": "account", "operator": "is", "value": "chase"})


def test_type_follows_the_sign_of_the_original_amount():
    assert holds({"field": "type", "operator": "is", "value": "Expense"}, amount="-0.01")
    assert holds({"field": "type", "operator": "is", "value": "Income"}, amount="3200.00")
    assert holds({"field": "type", "operator": "is", "value": "Income"}, amount="0")
    assert not holds({"field": "type", "operator": "is", "value": "Income"})


def test_every_condition_must_hold():
    both = [{"field": "merchant", "operator": "contains", "value": "star"},
            {"field": "amount", "operator": "at_least", "value": "10"}]
    assert not rules.matches(rule(conditions=both), subject())
    assert rules.matches(rule(conditions=both), subject(amount="-12"))


# ---- ordering and conflicts ----

def test_first_rule_wins_each_field_and_later_rules_fill_the_rest():
    first = rule(1, fields={"category": "Dining"})
    second = rule(2, fields={"category": "Misc", "merchant": "Starbucks", "notes": "n"})
    result = rules.plan([first, second], subject())
    assert result.values == {"category": ("Dining", 1), "merchant": ("Starbucks", 2),
                             "notes": ("n", 2)}
    flipped = rules.plan([second, first], subject())
    assert flipped.values["category"] == ("Misc", 2)


def test_tags_accumulate_and_the_first_rule_gets_credit():
    result = rules.plan([rule(1, fields={"tags": ["coffee", "work"]}),
                         rule(2, fields={"tags": ["work", "x"]})], subject())
    assert result.tags == {"coffee": 1, "work": 1, "x": 2}


def test_disabled_and_non_matching_rules_do_nothing():
    other = rule(2, conditions=[{"field": "account", "operator": "is", "value": "Amex"}])
    result = rules.plan([rule(1, enabled=False), other], subject())
    assert (result.values, result.tags, result.split, result.blocked) == ({}, {}, None, set())


def test_a_field_rule_is_never_blocked():
    result = rules.plan([rule(1, fields={"category": "A", "merchant": "M", "tags": ["t"]})],
                        subject())
    assert result.values == {"category": ("A", 1), "merchant": ("M", 1)}
    assert result.tags == {"t": 1}
    assert result.blocked == set()


# ---- split rules ----

SPLIT = [{"percent": "70", "category": "Groceries"}, {"remainder": True, "category": "Shopping"}]


def test_split_rule_ends_the_plan():
    result = rules.plan([rule(1, fields={"category": "A"}), rule(2, split=SPLIT),
                         rule(3, fields={"merchant": "Late"})], subject(splittable=True))
    assert result.split == rules.Split(2, SPLIT)
    assert (result.values, result.tags, result.blocked) == ({}, {}, set())


def test_split_rule_is_skipped_when_the_transaction_cannot_be_split_and_later_rules_continue():
    result = rules.plan([rule(1, split=SPLIT), rule(2, fields={"merchant": "Late"})],
                        subject(splittable=False))
    assert result.split is None
    assert result.values == {"merchant": ("Late", 2)}
    assert result.blocked == {1}


def test_split_rule_is_skipped_when_a_part_would_be_negative():
    many = [{"percent": "5"}] * 19 + [{"remainder": True}]
    result = rules.plan([rule(1, split=many)], subject(amount="-0.10", splittable=True))
    assert result.split is None
    assert result.blocked == {1}


def test_split_amounts_by_percent():
    assert rules.split_amounts(Decimal("-200.00"), SPLIT) == [Decimal("-140.00"), Decimal("-60.00")]


def test_last_percent_part_absorbs_rounding():
    parts = [{"percent": "33.33"}, {"percent": "33.33"}, {"percent": "33.34"}]
    amounts = rules.split_amounts(Decimal("-100.01"), parts)
    assert amounts == [Decimal("-33.33"), Decimal("-33.33"), Decimal("-33.35")]
    assert sum(amounts) == Decimal("-100.01")


def test_remainder_part_takes_what_is_left():
    amounts = rules.split_amounts(Decimal("-100.01"), [{"percent": "50"}, {"remainder": True}])
    assert amounts == [Decimal("-50.01"), Decimal("-50.00")]
    assert rules.split_amounts(Decimal("100.01"), [{"percent": "50"}, {"remainder": True}]) == [
        Decimal("50.01"), Decimal("50.00")]


def test_a_part_of_the_wrong_sign_makes_the_split_impossible():
    many = [{"percent": "5"}] * 19 + [{"remainder": True}]
    assert rules.split_amounts(Decimal("-0.10"), many) is None
    assert rules.split_amounts(Decimal("0.10"), many) is None


def test_zero_amount_splits_into_zero_parts():
    assert rules.split_amounts(Decimal(0), SPLIT) == [Decimal(0), Decimal(0)]
