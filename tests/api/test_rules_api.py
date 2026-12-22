"""The rules endpoints: listing, creating, changing, deleting, ordering, previewing, running."""

import logging
import sqlite3
from contextlib import closing

import db
import main
import pytest
from fastapi.testclient import TestClient
from test_main import (  # noqa: F401
    database,
    no_live_imap,
    patch,
    query,
    stored,
)
from test_review_api import create

COSTCO = [{"percent": "70", "category": "Groceries"}, {"remainder": True, "category": "Shopping"}]


@pytest.fixture
def client():
    return TestClient(main.app)


def merchant(text, operator="contains"):
    return [{"field": "merchant", "operator": operator, "value": text}]


def make(client, merchant="Netflix", amount="15.49", **kwargs):
    return create(client, merchant=merchant, amount=amount, **kwargs).json()["id"]


def add(client, name="Rule", conditions=None, actions=None, **kwargs):
    body = {"name": name, "conditions": merchant("netflix") if conditions is None else conditions,
            "actions": actions or {"fields": {"category": "Dining"}}, **kwargs}
    return client.post("/rules", json=body)


def listed(client):
    return client.get("/rules").json()["rules"]


def category_of(client, transaction_id):
    return next(t["category"] for t in stored(client) if t["id"] == transaction_id)


# ---- create ----

def test_create_a_field_rule(client):
    response = add(client, name="Coffee", conditions=merchant("starbucks"),
                   actions={"fields": {"category": "dining", "tags": ["coffee"]}})
    assert response.status_code == 201
    assert response.json() == {
        "rule": {"id": 1, "name": "Coffee", "position": 1, "enabled": True,
                 "conditions": merchant("starbucks"),
                 "actions": {"fields": {"category": "Dining", "tags": ["coffee"]}},
                 "matched_count": 0},
        "result": {"changed": 0, "skipped": 0}}


def test_create_a_split_rule(client):
    response = add(client, actions={"split": COSTCO})
    assert response.status_code == 201
    assert response.json()["rule"]["actions"] == {"split": COSTCO}


def test_create_backfills_past_transactions_and_reports_counts(client):
    ids = [make(client) for _ in range(10)]
    for transaction_id in ids[:2]:
        patch(client, transaction_id, {"category": "Groceries"})
    make(client, merchant="Hulu")
    body = add(client).json()
    assert body["result"] == {"changed": 10, "skipped": 0}
    assert body["rule"]["matched_count"] == 10
    assert [category_of(client, i) for i in ids] == ["Dining"] * 10


def test_create_positions(client):
    add(client, name="a")
    add(client, name="b")
    assert add(client, name="c").json()["rule"]["position"] == 3
    assert add(client, name="top", position=1).json()["rule"]["position"] == 1
    assert [(r["name"], r["position"]) for r in listed(client)] == [
        ("top", 1), ("a", 2), ("b", 3), ("c", 4)]


def test_create_disabled(client):
    transaction_id = make(client)
    assert add(client, enabled=False).json()["result"]["changed"] == 0
    assert category_of(client, transaction_id) is None


def test_a_matching_rule_takes_over_an_edited_transaction(client):
    transaction_id = make(client, merchant="NETFLIX.COM")
    patch(client, transaction_id, {"merchant": "Netflix"})
    body = add(client, actions={"fields": {"merchant": "Netflix"}}).json()
    item = next(t for t in stored(client) if t["id"] == transaction_id)
    assert item["pinned_fields"] == []
    assert item["applied_rules"] == [{"id": body["rule"]["id"], "name": "Rule",
                                      "fields": ["merchant"]}]


def test_created_transaction_shows_rule_results(client):
    add(client, conditions=merchant("shell"), actions={"fields": {"category": "Gas"}})
    body = create(client, merchant="Shell Oil").json()
    assert body["category"] == "Gas"
    assert body["applied_rules"] == [{"id": 1, "name": "Rule", "fields": ["category"]}]


def test_restored_transaction_gets_rules_made_while_it_was_deleted(client):
    transaction_id = make(client)
    client.request("DELETE", "/transactions", json={"ids": [transaction_id]})
    add(client)
    assert client.post("/transactions/restore", json={"ids": [transaction_id]}).json() == {
        "restored": [transaction_id], "not_found": []}
    assert category_of(client, transaction_id) == "Dining"


def test_split_rule_splits_matching_transactions(client):
    make(client, merchant="COSTCO WHSE #118", amount="200.00")
    body = add(client, conditions=merchant("costco"), actions={"split": COSTCO}).json()
    assert body["result"] == {"changed": 2, "skipped": 0}
    assert [(t["amount"], t["category"]) for t in stored(client)] == [
        ("140.00", "Groceries"), ("60.00", "Shopping")]


@pytest.mark.parametrize("override", [
    {"name": " "}, {"conditions": []}, {"actions": {"fields": {}}},
    {"actions": {"fields": {"category": "Dining"}, "split": COSTCO}},
    {"actions": {"split": [{"percent": "45"}, {"percent": "45"}]}},
    {"actions": {"split": [{"remainder": True}, {"percent": "30"}]}},
    {"position": 0}, {"from_transaction_id": 5}, {"extra": 1}])
def test_invalid_rules_are_422_and_store_nothing(client, override):
    assert add(client, **override).status_code == 422
    assert listed(client) == []


def test_unknown_category_is_422(client):
    response = add(client, actions={"fields": {"category": "Hobbies"}})
    assert (response.status_code, response.json()["detail"]) == (422, "unknown category")
    assert add(client, actions={"split": [{"percent": "50", "category": "Hobbies"},
                                          {"remainder": True}]}).status_code == 422
    assert listed(client) == []


def test_position_past_the_end_is_422(client):
    assert add(client, position=2).status_code == 422
    assert listed(client) == []


# ---- list ----

def test_list_is_empty_without_rules(client):
    response = client.get("/rules")
    assert (response.status_code, response.json()) == (200, {"rules": []})


def test_list_is_ordered_with_matched_counts(client):
    make(client)
    make(client, merchant="Hulu")
    add(client, name="b", conditions=merchant("hulu"))
    add(client, name="a", enabled=False)
    assert [(r["name"], r["position"], r["enabled"], r["matched_count"]) for r in listed(client)] == [
        ("b", 1, True, 1), ("a", 2, False, 1)]


# ---- update ----

def test_disable_reverts_and_keeps_the_rule(client):
    transaction_id = make(client)
    rule_id = add(client).json()["rule"]["id"]
    response = client.patch(f"/rules/{rule_id}", json={"enabled": False})
    assert response.status_code == 200
    assert response.json()["rule"]["enabled"] is False
    assert response.json()["result"] == {"changed": 1, "skipped": 0}
    assert category_of(client, transaction_id) is None
    assert [r["enabled"] for r in listed(client)] == [False]


def test_update_conditions_and_actions(client):
    first, second = make(client), make(client, merchant="Hulu")
    rule_id = add(client).json()["rule"]["id"]
    body = client.patch(f"/rules/{rule_id}", json={
        "name": "Hulu", "conditions": merchant("hulu"),
        "actions": {"fields": {"category": "Streaming"}}}).json()
    assert (body["rule"]["name"], body["result"]["changed"]) == ("Hulu", 2)
    assert (category_of(client, first), category_of(client, second)) == (None, "Streaming")


def test_update_unknown_rule_is_404_and_bad_values_are_422(client):
    assert client.patch("/rules/9", json={"name": "x"}).status_code == 404
    rule_id = add(client).json()["rule"]["id"]
    for body in ({}, {"name": None}, {"position": 2}, {"conditions": []},
                 {"actions": {"fields": {"category": "Hobbies"}}}):
        assert client.patch(f"/rules/{rule_id}", json=body).status_code == 422
    assert listed(client)[0]["name"] == "Rule"


@pytest.mark.parametrize("path", ["/rules/0", "/rules/abc", f"/rules/{2**63}"])
def test_ids_must_be_positive_integers(client, path):
    assert client.patch(path, json={"name": "x"}).status_code == 422
    assert client.delete(path).status_code == 422


# ---- delete ----

def test_delete_reverts_by_default(client):
    first, second = make(client), make(client)
    rule_id = add(client, actions={"fields": {"category": "Gas"}}).json()["rule"]["id"]
    response = client.delete(f"/rules/{rule_id}")
    assert (response.status_code, response.json()) == (200, {"changed": 2})
    assert category_of(client, first) is category_of(client, second) is None
    assert listed(client) == []


def test_delete_reports_what_reverting_changed(client):
    make(client)
    rule_id = add(client, actions={"fields": {"category": "Gas"}}).json()["rule"]["id"]
    assert client.delete(f"/rules/{rule_id}").json() == {"changed": 1}


def test_delete_can_keep_changes_which_a_later_rule_can_still_overwrite(client):
    transaction_id = make(client)
    rule_id = add(client, actions={"fields": {"category": "Gas"}}).json()["rule"]["id"]
    add(client, name="later", actions={"fields": {"category": "Dining"}})
    assert client.delete(f"/rules/{rule_id}", params={"keep_changes": "true"}).status_code == 200
    assert category_of(client, transaction_id) == "Dining"
    item = next(t for t in stored(client) if t["id"] == transaction_id)
    assert item["pinned_fields"] == []
    assert [(r["name"], r["position"]) for r in listed(client)] == [("later", 1)]


def test_delete_leaves_split_transactions_split(client):
    make(client, merchant="COSTCO", amount="10.00")
    rule_id = add(client, conditions=merchant("costco"), actions={"split": COSTCO}).json()["rule"]["id"]
    client.delete(f"/rules/{rule_id}")
    assert len(stored(client)) == 2


def test_delete_unknown_rule_is_404(client):
    assert client.delete("/rules/9").status_code == 404


# ---- order ----

def test_reorder_flips_the_winner(client):
    transaction_id = make(client)
    add(client, name="dining")
    add(client, name="gas", actions={"fields": {"category": "Gas"}})
    assert category_of(client, transaction_id) == "Dining"
    response = client.put("/rules/order", json={"ids": [2, 1]})
    assert response.status_code == 200
    assert [(r["id"], r["position"]) for r in response.json()["rules"]] == [(2, 1), (1, 2)]
    assert category_of(client, transaction_id) == "Gas"


@pytest.mark.parametrize("ids", [[1], [1, 1], [1, 2, 3], ["1", "2"]])
def test_reorder_with_the_wrong_ids_is_422_and_changes_nothing(client, ids):
    add(client)
    add(client)
    assert client.put("/rules/order", json={"ids": ids}).status_code == 422
    assert [r["id"] for r in listed(client)] == [1, 2]


# ---- preview ----

def tables(path):
    return [query(path, f"SELECT * FROM {name}")
            for name in ("transactions", "rules", "transaction_rule_effects", "transaction_tags")]


def test_preview_counts_and_changes_nothing(client, database):  # noqa: F811
    ids = [make(client) for _ in range(14)]
    for transaction_id in ids[:3]:
        patch(client, transaction_id, {"category": "Groceries"})
    before = tables(database)
    response = client.post("/rules/preview", json={
        "conditions": merchant("netflix"), "actions": {"fields": {"category": "Dining"}}})
    assert response.status_code == 200
    body = response.json()
    assert (body["matched"], body["would_change"], body["unchanged"], body["skipped"]) == (
        14, 14, 0, 0)
    assert len(body["sample"]) == 5
    assert {t["outcome"] for t in body["sample"]} == {"changes"}
    assert body["sample"][0]["changes"] == [
        {"field": "category", "before": body["sample"][0]["changes"][0]["before"],
         "after": "Dining"}]
    assert tables(database) == before


def test_preview_of_an_edit(client, database):  # noqa: F811
    transaction_id = make(client)
    rule_id = add(client).json()["rule"]["id"]
    before = tables(database)
    body = client.post("/rules/preview", json={
        "rule_id": rule_id, "conditions": merchant("hulu"),
        "actions": {"fields": {"category": "Dining"}}}).json()
    assert (body["matched"], body["would_change"]) == (0, 0)
    assert tables(database) == before
    assert category_of(client, transaction_id) == "Dining"


def test_preview_rejects_bad_input(client):
    base = {"conditions": merchant("x"), "actions": {"fields": {"notes": "n"}}}
    for body in ({}, {**base, "conditions": []}, {**base, "rule_id": 99}, {**base, "position": 4},
                 {**base, "from_transaction_id": 99}, {**base, "rule_id": 0},
                 {**base, "actions": {"fields": {"category": "Hobbies"}}}):
        assert client.post("/rules/preview", json=body).status_code == 422


# ---- run ----

def test_run_changes_nothing_after_an_application(client):
    make(client)
    add(client)
    response = client.post("/rules/run")
    assert (response.status_code, response.json()) == (200, {"changed": 0})


def test_run_applies_rules_that_were_stored_without_applying(client, database):  # noqa: F811
    transaction_id = make(client)
    with closing(sqlite3.connect(database)) as conn, conn:
        conn.execute("INSERT INTO rules (name, position, conditions, actions, created_at)"
                     " VALUES ('x', 1, '[]', '{\"fields\":{\"category\":\"Gas\"}}', 'now')")
    assert client.post("/rules/run").json() == {"changed": 1}
    assert category_of(client, transaction_id) == "Gas"


# ---- availability and errors ----

def test_rules_are_available_during_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert client.get("/rules").status_code == 200
        assert add(client).status_code == 201
    finally:
        main._refresh_lock.release()


def failing(*args, **kwargs):
    raise sqlite3.OperationalError("disk full")


CALLS = [
    ("get", "/rules", None, "list_rules"),
    ("post", "/rules", {"name": "n", "conditions": merchant("x"),
                        "actions": {"fields": {"notes": "n"}}}, "create_rule"),
    ("patch", "/rules/1", {"name": "n"}, "update_rule"),
    ("delete", "/rules/1", None, "delete_rule"),
    ("put", "/rules/order", {"ids": []}, "reorder_rules"),
    ("post", "/rules/preview", {"conditions": merchant("x"),
                                "actions": {"fields": {"notes": "n"}}}, "preview_rule"),
    ("post", "/rules/run", None, "apply_rules")]


@pytest.mark.parametrize(("method", "path", "body", "function"), CALLS)
def test_database_failure_is_500(client, monkeypatch, caplog, method, path, body, function):
    monkeypatch.setattr(db, function, failing)
    caplog.set_level(logging.INFO, logger="cheddar")
    response = getattr(client, method)(path, **({"json": body} if body is not None else {}))
    assert response.status_code == 500
    assert "database" in response.json()["detail"]
    assert any(r.levelno == logging.ERROR and r.exc_info for r in caplog.records)


@pytest.mark.parametrize(("method", "path", "body", "function"), CALLS)
def test_unusable_database_is_500(client, tmp_path, monkeypatch, method, path, body, function):
    monkeypatch.setattr(db, "DB_PATH", str(tmp_path / "missing" / "x.db"))
    response = getattr(client, method)(path, **({"json": body} if body is not None else {}))
    assert response.status_code == 500


def test_failure_while_applying_undoes_the_rule(client, database, monkeypatch):  # noqa: F811
    make(client)
    real = db.apply_rules

    def boom(conn, *args):
        real(conn, *args)
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "apply_rules", boom)
    assert add(client).status_code == 500
    # Not monkeypatch.undo(), which would also undo the database fixture's path.
    monkeypatch.setattr(db, "apply_rules", real)
    assert listed(client) == []
    assert category_of(client, 1) is None
