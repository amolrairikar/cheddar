"""Validation of rule conditions, actions and requests."""

import pytest
import schemas
from pydantic import ValidationError

MERCHANT = {"field": "merchant", "operator": "contains", "value": "starbucks"}
FIELDS = {"fields": {"category": "Dining", "tags": ["coffee"]}}
SPLIT = {"split": [{"percent": "70", "category": "Groceries"},
                   {"remainder": True, "category": "Shopping"}]}


def create(**overrides):
    body = {"name": "Coffee", "conditions": [MERCHANT], "actions": FIELDS, **overrides}
    return schemas.RuleCreate.model_validate(body)


def test_field_rule_is_accepted_and_stored_canonically():
    rule = create(name="  Coffee  ", conditions=[{**MERCHANT, "value": " starbucks "}])
    assert rule.name == "Coffee"
    assert schemas.conditions_json(rule.conditions) == [
        {"field": "merchant", "operator": "contains", "value": "starbucks"}]
    assert schemas.actions_json(rule.actions) == FIELDS
    assert (rule.enabled, rule.position) == (True, None)


def test_every_field_action_is_stored_and_unset_ones_are_left_out():
    actions = {"fields": {"category": "A", "merchant": " M ", "tags": [" t "],
                          "transaction_type": "Income", "reviewed": True, "notes": " n "}}
    assert schemas.actions_json(create(actions=actions).actions) == {"fields": {
        "category": "A", "merchant": "M", "tags": ["t"], "transaction_type": "Income",
        "reviewed": True, "notes": "n"}}


def test_split_rule_is_accepted_as_given():
    assert schemas.actions_json(create(actions=SPLIT).actions) == SPLIT


def test_split_parts_keep_a_null_category():
    stored = schemas.actions_json(create(actions={"split": [{"percent": 50}, {"percent": "50"}]}).actions)
    assert stored == {"split": [{"percent": "50", "category": None},
                                {"percent": "50", "category": None}]}


def test_every_amount_condition_is_accepted():
    conditions = [
        {"field": "amount", "operator": "equals", "value": "6.75"},
        {"field": "amount", "operator": "at_least", "value": 5},
        {"field": "amount", "operator": "at_most", "value": "1E+1"},
        {"field": "amount", "operator": "between", "min": "5", "max": "10"},
        {"field": "amount", "operator": "between", "min": "5", "max": "5"},
        {"field": "account", "operator": "is", "value": "Chase"},
        {"field": "type", "operator": "is", "value": "Income"}]
    stored = schemas.conditions_json(create(conditions=conditions[:6] + [conditions[6]]).conditions)
    assert stored[1] == {"field": "amount", "operator": "at_least", "value": "5"}
    assert stored[2]["value"] == "10"
    assert stored[3] == {"field": "amount", "operator": "between", "min": "5", "max": "10"}


@pytest.mark.parametrize("overrides", [
    {"name": "  "}, {"name": "x" * 101}, {"conditions": []},
    {"conditions": [MERCHANT] * 11},
    {"conditions": [{**MERCHANT, "value": " "}]},
    {"conditions": [{**MERCHANT, "operator": "starts_with"}]},
    {"conditions": [{"field": "category", "operator": "is", "value": "x"}]},
    {"conditions": [{"field": "amount", "operator": "equals", "value": "-1"}]},
    {"conditions": [{"field": "amount", "operator": "equals", "value": "abc"}]},
    {"conditions": [{"field": "amount", "operator": "equals", "value": "NaN"}]},
    {"conditions": [{"field": "amount", "operator": "between", "min": "10", "max": "5"}]},
    {"conditions": [{"field": "amount", "operator": "between", "min": "5"}]},
    {"conditions": [{"field": "amount", "operator": "equals", "min": "5", "value": "1"}]},
    {"conditions": [{"field": "account", "operator": "is", "value": ""}]},
    {"conditions": [{"field": "type", "operator": "is", "value": "Transfer"}]},
    {"actions": {"fields": {}}},
    {"actions": {"fields": {"category": None}}},
    {"actions": {"fields": {"category": " "}}},
    {"actions": {"fields": {"tags": []}}},
    {"actions": {"fields": {"tags": [" "]}}},
    {"actions": {"fields": {"reviewed": False}}},
    {"actions": {"fields": {"transaction_type": "Other"}}},
    {"actions": {"fields": {"notes": "x" * 2001}}},
    {"actions": {"fields": {"notes": " "}}},
    {"actions": {"fields": {"amount": "1"}}},
    {"actions": {"fields": {"category": "A"}, "split": SPLIT["split"]}},
    {"actions": {}},
    {"actions": {"split": SPLIT["split"][:1]}},
    {"actions": {"split": [{"percent": "30"}] * 21}},
    {"actions": {"split": [{"percent": "50"}, {"percent": "40"}]}},
    {"actions": {"split": [{"percent": "60"}, {"percent": "60"}]}},
    {"actions": {"split": [{"percent": "100"}, {"remainder": True}]}},
    {"actions": {"split": [{"remainder": True}, {"percent": "30"}]}},
    {"actions": {"split": [{"percent": "30"}, {"remainder": True}, {"remainder": True}]}},
    {"actions": {"split": [{"percent": "0"}, {"percent": "100"}]}},
    {"actions": {"split": [{"percent": "101"}, {"remainder": True}]}},
    {"actions": {"split": [{"percent": "50", "remainder": True}, {"percent": "50"}]}},
    {"enabled": "yes"}, {"position": 0}, {"position": "1"}, {"from_transaction_id": 1},
    {"extra": 1}, {"id": 4}])
def test_invalid_rules_are_rejected(overrides):
    with pytest.raises(ValidationError):
        create(**overrides)


def test_a_rule_needs_a_name_conditions_and_actions():
    for missing in ("name", "conditions", "actions"):
        body = {"name": "x", "conditions": [MERCHANT], "actions": FIELDS}
        del body[missing]
        with pytest.raises(ValidationError):
            schemas.RuleCreate.model_validate(body)


def test_update_changes_only_what_is_sent():
    update = schemas.RuleUpdate.model_validate({"enabled": False, "name": "New"})
    assert update.model_fields_set == {"enabled", "name"}
    assert schemas.RuleUpdate.model_validate({"conditions": [MERCHANT]}).conditions
    assert schemas.RuleUpdate.model_validate({"actions": SPLIT}).actions


@pytest.mark.parametrize("body", [
    {}, {"name": None}, {"enabled": None}, {"conditions": None}, {"actions": None},
    {"position": 2}, {"enabled": "no"}, {"name": ""}, {"conditions": []},
    {"actions": {"fields": {}}}])
def test_invalid_updates_are_rejected(body):
    with pytest.raises(ValidationError):
        schemas.RuleUpdate.model_validate(body)


def test_preview_has_defaults_and_optional_targets():
    preview = schemas.RulePreview.model_validate({"conditions": [MERCHANT], "actions": FIELDS})
    assert (preview.name, preview.enabled, preview.rule_id, preview.position) == (
        "Preview", True, None, None)
    full = schemas.RulePreview.model_validate({
        "conditions": [MERCHANT], "actions": SPLIT, "rule_id": 3, "position": 2,
        "name": "n", "enabled": False})
    assert (full.rule_id, full.position, full.enabled) == (3, 2, False)


@pytest.mark.parametrize("body", [
    {"conditions": [MERCHANT]}, {"actions": FIELDS}, {"conditions": [MERCHANT], "actions": FIELDS,
                                                       "rule_id": 0}])
def test_invalid_previews_are_rejected(body):
    with pytest.raises(ValidationError):
        schemas.RulePreview.model_validate(body)


def test_order_takes_a_list_of_integers():
    assert schemas.RuleOrder.model_validate({"ids": [2, 1]}).ids == [2, 1]
    for body in ({}, {"ids": ["1"]}, {"ids": [1], "x": 1}):
        with pytest.raises(ValidationError):
            schemas.RuleOrder.model_validate(body)
