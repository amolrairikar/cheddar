"""Review status, notes, edited dates, manual transactions, restore and categories."""

import sqlite3

import db
import main
import pytest
from fastapi.testclient import TestClient
from test_main import (  # noqa: F401
    database,
    delete,
    listed_ids,
    no_live_imap,
    patch,
    query,
    seed_transactions,
    stored,
)

NEW = {"merchant": "Corner Bakery", "amount": "12.50", "transaction_type": "Expense",
       "transaction_date": "2026-12-19", "account": "Chase Sapphire"}


@pytest.fixture
def client():
    return TestClient(main.app)


def create(client, **overrides):
    return client.post("/transactions", json={**NEW, **overrides})


# ---- list fields ----

def test_list_items_have_review_fields(client, database):  # noqa: F811
    seed_transactions(database, 1)
    [item] = stored(client)
    assert item["transaction_date"] == "2026-10-29"
    assert (item["notes"], item["reviewed"], item["manual"]) == (None, False, False)


def test_list_shows_manual_and_parsed_transactions(client, database):  # noqa: F811
    seed_transactions(database, 1)
    create(client)
    assert [(t["id"], t["manual"]) for t in stored(client)] == [(1, False), (2, True)]


# ---- update: new fields ----

def test_patch_reviewed_round_trip(client, database):  # noqa: F811
    seed_transactions(database, 1)
    assert patch(client, 1, {"reviewed": True}).json()["reviewed"] is True
    assert stored(client)[0]["reviewed"] is True
    assert patch(client, 1, {"reviewed": False}).json()["reviewed"] is False


def test_patch_notes_set_trimmed_and_cleared(client, database):  # noqa: F811
    seed_transactions(database, 1)
    assert patch(client, 1, {"notes": "  Birthday dinner  "}).json()["notes"] == "Birthday dinner"
    assert patch(client, 1, {"notes": None}).json()["notes"] is None
    patch(client, 1, {"notes": "x"})
    assert patch(client, 1, {"notes": "   "}).json()["notes"] is None
    assert query(database, "SELECT notes FROM transactions") == [(None,)]


def test_patch_notes_length_limit(client, database):  # noqa: F811
    seed_transactions(database, 1)
    assert patch(client, 1, {"notes": "a" * 2000}).status_code == 200
    assert patch(client, 1, {"notes": "a" * 2001}).status_code == 422


def test_patch_date_edit_and_revert_keep_timestamp(client, database):  # noqa: F811
    seed_transactions(database, 1)
    body = patch(client, 1, {"transaction_date": "2026-10-28"}).json()
    assert body["transaction_date"] == "2026-10-28"
    assert body["transaction_timestamp"] == "2026-10-29T22:01:51+00:00"
    body = patch(client, 1, {"transaction_date": None}).json()
    assert body["transaction_date"] == "2026-10-29"
    assert body["transaction_timestamp"] == "2026-10-29T22:01:51+00:00"


def test_patch_category_uses_list_spelling(client, database):  # noqa: F811
    seed_transactions(database, 1)
    assert patch(client, 1, {"category": "  travel "}).json()["category"] == "Travel"


@pytest.mark.parametrize("body", [
    {"reviewed": None}, {"reviewed": "yes"}, {"reviewed": 1}, {"notes": 5},
    {"transaction_date": "2026-02-30"}, {"transaction_date": "19/12/2026"},
    {"transaction_date": "2026-12-19T00:00:00"}, {"transaction_date": 20261219},
    {"category": "Hobbies"}, {"manual": True}, {"reviewed_at": "2026-01-01"},
])
def test_patch_invalid_values_change_nothing(client, database, body):  # noqa: F811
    seed_transactions(database, 1)
    [before] = stored(client)
    assert patch(client, 1, {"merchant": "Changed", **body}).status_code == 422
    assert stored(client) == [before]


def test_patch_unknown_category_is_422_with_detail(client, database):  # noqa: F811
    seed_transactions(database, 1)
    response = patch(client, 1, {"category": "Hobbies"})
    assert response.status_code == 422
    assert response.json() == {"detail": "unknown category"}


def test_patch_new_category_after_creating_it(client, database):  # noqa: F811
    seed_transactions(database, 1)
    client.post("/categories", json={"name": "Hobbies", "group": "Expenses"})
    assert patch(client, 1, {"category": "hobbies"}).json()["category"] == "Hobbies"


def test_review_state_survives_delete_and_restore(client, database):  # noqa: F811
    seed_transactions(database, 1)
    patch(client, 1, {"reviewed": True, "notes": "n", "tags": ["a"]})
    [before] = stored(client)
    delete(client, {"ids": [1]})
    assert client.post("/transactions/restore", json={"ids": [1]}).status_code == 200
    assert stored(client) == [before]


# ---- date filters use the edited date ----

def test_date_filters_use_edited_date(client, database):  # noqa: F811
    seed_transactions(database, 2)  # dated 2026-10-29
    patch(client, 1, {"transaction_date": "2026-10-31"})
    assert listed_ids(client, start_date="2026-10-30") == [1]
    assert listed_ids(client, end_date="2026-10-30") == [2]
    patch(client, 1, {"transaction_date": None})
    assert listed_ids(client, start_date="2026-10-30") == []


# ---- create ----

def test_create_returns_201_with_the_transaction(client):
    response = create(client, category="dining", tags=["lunch", " lunch "], notes=" With Sam ")
    assert response.status_code == 201
    assert response.json() == {
        "id": 1, "original_merchant": "Corner Bakery", "original_amount": "12.50",
        "merchant": "Corner Bakery", "amount": "12.50",
        "original_account_name": "Chase Sapphire", "friendly_account_name": None,
        "transaction_timestamp": "2026-12-19T00:00:00+00:00", "transaction_date": "2026-12-19",
        "category": "Dining", "transaction_type": "Expense", "tags": ["lunch"],
        "notes": "With Sam", "reviewed": False, "manual": True, "deleted_at": None,
        "split_group_id": None, "recurrence": None, "recurring_transaction_id": None,
        "pinned_fields": ["category", "notes", "tags"], "applied_rules": []}
    assert stored(client) == [response.json()]
    assert query(db.DB_PATH, "SELECT source_email_id FROM transactions") == [(None,)]


def test_create_with_only_required_fields(client):
    body = create(client).json()
    assert (body["category"], body["notes"], body["tags"]) == (None, None, [])


def test_create_blank_notes_are_left_empty(client):
    assert create(client, notes="   ").json()["notes"] is None


def test_create_normalizes_amount(client):
    assert create(client, amount="1E+3").json()["amount"] == "1000"


def test_create_survives_a_refresh(client):
    from case_files import case_eml
    from imap_fakes import FakeIMAP

    created = create(client).json()
    FakeIMAP.messages = {"1": case_eml("chase/card_alert")}
    assert client.post("/refresh").status_code == 200
    assert stored(client)[0] == created
    assert len(stored(client)) == 2


def test_create_is_not_blocked_by_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert create(client).status_code == 201
    finally:
        main._refresh_lock.release()


@pytest.mark.parametrize("missing", ["merchant", "amount", "transaction_type",
                                     "transaction_date", "account"])
def test_create_requires_every_required_field(client, missing):
    body = {k: v for k, v in NEW.items() if k != missing}
    assert client.post("/transactions", json=body).status_code == 422
    assert stored(client) == []


@pytest.mark.parametrize("overrides", [
    {"merchant": "  "}, {"account": ""}, {"amount": "abc"}, {"amount": "1e999999999"},
    {"amount": "123456789012345678901"}, {"transaction_type": "Transfer"},
    {"transaction_date": "19/12/2026"}, {"transaction_date": "2026-02-30"},
    {"category": "Hobbies"}, {"category": "  "}, {"tags": None}, {"tags": [" "]},
    {"notes": "a" * 2001}, {"reviewed": True}, {"id": 5}, {"manual": False},
])
def test_create_invalid_values_create_nothing(client, overrides):
    assert create(client, **overrides).status_code == 422
    assert stored(client) == []


def test_create_unknown_category_detail(client):
    response = create(client, category="Hobbies")
    assert response.json() == {"detail": "unknown category"}


@pytest.mark.parametrize("raw", ["", "[]", "nope"])
def test_create_rejects_a_body_that_is_not_an_object(client, raw):
    response = client.post("/transactions", content=raw,
                           headers={"content-type": "application/json"})
    assert response.status_code == 422


def test_create_database_failure_is_500_and_creates_nothing(client, monkeypatch):
    real = db.create_transaction

    def boom(*args, **kwargs):
        real(*args, **kwargs)
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "create_transaction", boom)
    response = create(client)
    assert response.status_code == 500
    assert response.json() == {"detail": "could not create the transaction in the database"}
    monkeypatch.setattr(db, "create_transaction", real)
    assert stored(client) == []


# ---- restore ----

def restore(client, body):
    return client.post("/transactions/restore", json=body)


def test_restore_transactions(client, database):  # noqa: F811
    seed_transactions(database, 3)
    patch(client, 1, {"tags": ["a"], "notes": "n"})
    [first] = [t for t in stored(client) if t["id"] == 1]
    delete(client, {"ids": [1, 2]})
    response = restore(client, {"ids": [1, 2]})
    assert response.status_code == 200
    assert response.json() == {"restored": [1, 2], "not_found": []}
    assert listed_ids(client) == [1, 2, 3]
    assert stored(client)[0] == first


def test_restore_reports_active_and_unknown_ids(client, database):  # noqa: F811
    seed_transactions(database, 1)
    assert restore(client, {"ids": [1, 9999]}).json() == {"restored": [], "not_found": [1, 9999]}


def test_restore_duplicate_and_empty(client, database):  # noqa: F811
    seed_transactions(database, 1)
    delete(client, {"ids": [1]})
    assert restore(client, {"ids": [1, 1]}).json() == {"restored": [1], "not_found": []}
    assert restore(client, {"ids": []}).json() == {"restored": [], "not_found": []}


@pytest.mark.parametrize("body", [{"ids": ["a"]}, {}, {"ids": 1}])
def test_restore_invalid_body_is_422(client, database, body):  # noqa: F811
    seed_transactions(database, 1)
    delete(client, {"ids": [1]})
    assert restore(client, body).status_code == 422
    assert listed_ids(client) == []


def test_restore_is_not_blocked_by_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert restore(client, {"ids": []}).status_code == 200
    finally:
        main._refresh_lock.release()


def test_restore_database_failure_is_500(client, database, monkeypatch):  # noqa: F811
    seed_transactions(database, 1)
    delete(client, {"ids": [1]})
    real = db.restore_transactions

    def boom(*args):
        real(*args)
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "restore_transactions", boom)
    response = restore(client, {"ids": [1]})
    assert response.status_code == 500
    assert response.json() == {"detail": "could not restore transactions in the database"}
    monkeypatch.setattr(db, "restore_transactions", real)
    assert listed_ids(client) == []


# ---- categories ----

DINING = {"name": "Dining", "color": "#e0742c", "group": "Expenses", "transaction_count": 0}
EXPENSES = [
    "Groceries", "Dining", "Transport", "Shopping", "Utilities", "Entertainment",
    "Health & Wellness", "Travel", "Mortgage/Rent", "Gas", "Medical", "Miscellaneous",
    "Alcohol & Bars", "Auto", "Streaming"]


def categories(client):
    return client.get("/categories").json()["categories"]


def test_list_categories(client):
    response = client.get("/categories")
    assert response.status_code == 200
    items = response.json()["categories"]
    assert len(items) == 18
    assert [i["name"] for i in items] == sorted((i["name"] for i in items), key=str.casefold)
    assert DINING in items
    assert sorted(i["name"] for i in items if i["group"] == "Expenses") == sorted(EXPENSES)
    assert sorted(i["name"] for i in items if i["group"] == "Income") == [
        "Bonus", "Paycheck", "Stock Plan"]
    names = {i["name"] for i in items}
    assert names.isdisjoint({"Bills & Utilities", "Health", "Home", "Income", "Transfer"})


def test_list_counts_active_transactions(client, database):  # noqa: F811
    seed_transactions(database, 3)
    patch(client, 1, {"category": "Dining"})
    patch(client, 2, {"category": "Dining"})
    client.request("DELETE", "/transactions", json={"ids": [2]})
    assert {i["name"]: i["transaction_count"] for i in categories(client)}["Dining"] == 1


def test_category_without_color_lists_null(client):
    client.post("/categories", json={"name": "Pets", "group": "Expenses"})
    assert {"name": "Pets", "color": None, "group": "Expenses",
            "transaction_count": 0} in categories(client)


def test_create_category(client):
    response = client.post(
        "/categories", json={"name": "  Pets  ", "group": "Expenses", "color": "#a35fb5"})
    assert response.status_code == 201
    expected = {"name": "Pets", "color": "#a35fb5", "group": "Expenses", "transaction_count": 0}
    assert response.json() == expected
    assert expected in categories(client)


def test_create_income_category_without_color(client):
    assert client.post("/categories", json={"name": "Interest", "group": "Income"}).json() == {
        "name": "Interest", "color": None, "group": "Income", "transaction_count": 0}


@pytest.mark.parametrize("name", ["travel", "TRAVEL", " Travel "])
def test_create_duplicate_category_is_409(client, name):
    response = client.post(
        "/categories", json={"name": name, "group": "Expenses", "color": "#000000"})
    assert response.status_code == 409
    assert response.json() == {"detail": "category already exists"}
    assert {"name": "Travel", "color": "#4b5fc4", "group": "Expenses",
            "transaction_count": 0} in categories(client)


def test_create_duplicate_in_the_other_group_is_409(client):
    response = client.post("/categories", json={"name": "travel", "group": "Income"})
    assert response.status_code == 409


@pytest.mark.parametrize("body", [
    {"name": "   ", "group": "Expenses"}, {"name": "", "group": "Expenses"},
    {"name": "a" * 51, "group": "Expenses"}, {"name": "Pets", "group": "Expenses", "color": "red"},
    {"name": "Pets", "group": "Expenses", "color": "#12345"},
    {"name": "Pets", "group": "Expenses", "color": "#12345g"},
    {"name": "Pets", "group": "Expenses", "color": "#1234567"},
    {"name": "Pets", "group": "Expenses", "id": 1}, {"color": "#000000", "group": "Income"},
    {"name": 5, "group": "Expenses"}, {},
    {"name": "Pets"}, {"name": "Pets", "group": None}, {"name": "Pets", "group": "Other"},
    {"name": "Pets", "group": "income"}, {"name": "Pets", "group": "expenses"},
])
def test_create_category_invalid_is_422(client, body):
    assert client.post("/categories", json=body).status_code == 422
    assert len(categories(client)) == 18


def test_create_category_name_at_the_limit(client):
    assert client.post(
        "/categories", json={"name": "a" * 50, "group": "Expenses"}).status_code == 201


def test_create_category_is_not_blocked_by_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert client.post(
            "/categories", json={"name": "Pets", "group": "Expenses"}).status_code == 201
    finally:
        main._refresh_lock.release()


def test_category_database_failures_are_500(client, monkeypatch):
    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "list_categories", boom)
    monkeypatch.setattr(db, "create_category", boom)
    monkeypatch.setattr(db, "update_category", boom)
    monkeypatch.setattr(db, "delete_category", boom)
    response = client.get("/categories")
    assert response.status_code == 500
    assert response.json() == {"detail": "could not read categories from the database"}
    response = client.post("/categories", json={"name": "Pets", "group": "Expenses"})
    assert response.status_code == 500
    assert response.json() == {"detail": "could not add the category to the database"}
    response = client.patch("/categories/Dining", json={"color": "#112233"})
    assert response.status_code == 500
    assert response.json() == {"detail": "could not update the category in the database"}
    response = client.delete("/categories/Dining")
    assert response.status_code == 500
    assert response.json() == {"detail": "could not delete the category from the database"}


# ---- update and delete categories ----

def test_update_category_color(client):
    response = client.patch("/categories/Dining", json={"color": "#112233"})
    assert response.status_code == 200
    assert response.json() == {**DINING, "color": "#112233"}
    assert {**DINING, "color": "#112233"} in categories(client)


def test_update_category_clears_color(client):
    assert client.patch("/categories/Dining", json={"color": None}).json()["color"] is None


def test_update_category_matches_name_ignoring_case(client):
    assert client.patch("/categories/dining", json={"color": "#112233"}).status_code == 200


def test_rename_category_renames_all_its_transactions(client, database):  # noqa: F811
    seed_transactions(database, 3)
    for i in (1, 2, 3):
        patch(client, i, {"category": "Dining"})
    client.request("DELETE", "/transactions", json={"ids": [3]})
    response = client.patch("/categories/Dining", json={"name": "  Eating Out  "})
    assert response.status_code == 200
    assert response.json() == {**DINING, "name": "Eating Out", "transaction_count": 2}
    assert "Dining" not in {i["name"] for i in categories(client)}
    assert {t["category"] for t in client.get("/transactions").json()["transactions"]} == {
        "Eating Out"}
    client.post("/transactions/restore", json={"ids": [3]})
    assert {t["category"] for t in client.get("/transactions").json()["transactions"]} == {
        "Eating Out"}


def test_update_category_with_a_slash_in_its_name(client):
    response = client.patch("/categories/Mortgage%2FRent", json={"color": "#112233"})
    assert response.status_code == 200
    assert response.json()["name"] == "Mortgage/Rent"
    assert client.delete("/categories/Mortgage%2FRent").status_code == 204
    assert "Mortgage/Rent" not in {i["name"] for i in categories(client)}


def test_update_category_case_only_rename(client):
    assert client.patch("/categories/travel", json={"name": "Trips"}).status_code == 200
    response = client.patch("/categories/trips", json={"name": "TRIPS"})
    assert response.status_code == 200 and response.json()["name"] == "TRIPS"


@pytest.mark.parametrize("name", ["travel", "Bonus"])
def test_rename_to_a_taken_name_is_409(client, name):
    response = client.patch("/categories/Dining", json={"name": name})
    assert response.status_code == 409
    assert response.json() == {"detail": "category already exists"}
    assert DINING in categories(client)


def test_update_unknown_category_is_404(client):
    response = client.patch("/categories/Nothing", json={"color": "#112233"})
    assert response.status_code == 404
    assert response.json() == {"detail": "category not found"}


@pytest.mark.parametrize("body", [
    {"group": "Income"}, {"name": "Dining", "group": "Expenses"}, {}, {"name": "   "},
    {"name": "a" * 51}, {"name": None}, {"color": "red"}, {"color": "#12345"}, {"id": 1},
    {"name": 5}, [], "x",
])
def test_update_category_invalid_is_422(client, body):
    assert client.patch("/categories/Dining", json=body).status_code == 422
    assert DINING in categories(client)


def test_update_category_without_a_body_is_422(client):
    assert client.patch("/categories/Dining").status_code == 422


def test_group_cannot_be_changed(client):
    client.patch("/categories/Bonus", json={"group": "Expenses"})
    assert {i["name"]: i["group"] for i in categories(client)}["Bonus"] == "Income"


def test_delete_category_uncategorizes_transactions(client, database):  # noqa: F811
    seed_transactions(database, 3)
    for i in (1, 2, 3):
        patch(client, i, {"category": "Streaming"})
    client.request("DELETE", "/transactions", json={"ids": [3]})
    response = client.delete("/categories/streaming")
    assert response.status_code == 204 and response.content == b""
    assert "Streaming" not in {i["name"] for i in categories(client)}
    assert {t["category"] for t in client.get("/transactions").json()["transactions"]} == {None}


def test_deleted_default_stays_deleted(client):
    assert client.delete("/categories/Streaming").status_code == 204
    assert "Streaming" not in {i["name"] for i in categories(client)}  # the next open seeds again


def test_delete_unknown_category_is_404(client):
    response = client.delete("/categories/Nothing")
    assert response.status_code == 404
    assert response.json() == {"detail": "category not found"}


def test_update_and_delete_are_not_blocked_by_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert client.patch("/categories/Dining", json={"color": "#112233"}).status_code == 200
        assert client.delete("/categories/Dining").status_code == 204
    finally:
        main._refresh_lock.release()


@pytest.mark.parametrize("method", ["PATCH", "DELETE"])
def test_category_update_and_delete_allowed_cross_origin(client, method):
    response = client.options("/categories/Dining", headers={
        "Origin": "http://127.0.0.1:3000", "Access-Control-Request-Method": method})
    assert response.status_code == 200
    assert method in response.headers["access-control-allow-methods"]


# ---- split ----

def split_body(*amounts, **first):
    parts = [{"merchant": f"Part {n}", "amount": a, "transaction_type": "Expense",
              "transaction_date": "2026-12-18"} for n, a in enumerate(amounts, 1)]
    parts[0].update(first)
    return {"parts": parts}


def split(client, transaction_id, body):
    return client.post(f"/transactions/{transaction_id}/split", json=body)


def test_split_returns_every_part(client):
    create(client, amount="-184.32")
    response = split(client, 1, split_body("-120.00", "-64.32", category="dining", tags=["a"]))
    assert response.status_code == 200
    first, second = response.json()["transactions"]
    assert (first["id"], first["amount"], first["category"], first["tags"]) == (
        1, "-120.00", "Dining", ["a"])
    assert (second["id"], second["amount"], second["reviewed"], second["manual"]) == (
        2, "-64.32", False, True)
    assert first["split_group_id"] and first["split_group_id"] == second["split_group_id"]
    assert stored(client) == [first, second]


def test_split_into_three(client):
    create(client, amount="-9.00")
    items = split(client, 1, split_body("-3.00", "-3.00", "-3.00")).json()["transactions"]
    assert len(items) == 3


@pytest.mark.parametrize("amounts", [("-100.00", "-84.31"), ("-100.00", "-84.33")])
def test_split_amounts_that_do_not_add_up_change_nothing(client, amounts):
    create(client, amount="-184.32")
    before = stored(client)
    response = split(client, 1, split_body(*amounts))
    assert response.status_code == 422
    assert stored(client) == before


def test_split_unknown_category_is_422_and_changes_nothing(client):
    create(client, amount="-10.00")
    before = stored(client)
    response = split(client, 1, split_body("-5.00", "-5.00", category="Nope"))
    assert (response.status_code, response.json()) == (422, {"detail": "unknown category"})
    assert stored(client) == before


@pytest.mark.parametrize("amounts", [("-10.00",), tuple(["-0.50"] * 21)])
def test_split_needs_two_to_twenty_parts(client, amounts):
    create(client, amount="-10.00")
    assert split(client, 1, split_body(*amounts)).status_code == 422
    assert len(stored(client)) == 1


def test_split_twenty_parts_is_allowed(client):
    create(client, amount="-10.00")
    assert split(client, 1, split_body(*["-0.50"] * 20)).status_code == 200


@pytest.mark.parametrize("change", [
    {"merchant": "  "}, {"amount": "abc"}, {"transaction_date": "2026-13-01"},
    {"transaction_type": "Other"}, {"extra": 1}])
def test_split_invalid_part_is_422(client, change):
    create(client, amount="-10.00")
    assert split(client, 1, split_body("-5.00", "-5.00", **change)).status_code == 422
    assert len(stored(client)) == 1


def test_split_missing_or_deleted_transaction_is_404(client):
    assert split(client, 9, split_body("-5.00", "-5.00")).status_code == 404
    create(client, amount="-10.00")
    client.request("DELETE", "/transactions", json={"ids": [1]})
    response = split(client, 1, split_body("-5.00", "-5.00"))
    assert (response.status_code, response.json()) == (404, {"detail": "transaction not found"})
    assert stored(client, deleted="true")[0]["split_group_id"] is None


def test_split_database_failure_is_500_and_changes_nothing(client, monkeypatch):
    create(client, amount="-10.00")
    before = stored(client)
    real = db.split_transaction

    def boom(*args, **kwargs):
        real(*args, **kwargs)
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "split_transaction", boom)
    response = split(client, 1, split_body("-5.00", "-5.00"))
    assert response.status_code == 500
    assert response.json() == {"detail": "could not split the transaction in the database"}
    monkeypatch.setattr(db, "split_transaction", real)
    assert stored(client) == before


def test_split_is_not_blocked_by_a_refresh(client):
    create(client, amount="-10.00")
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert split(client, 1, split_body("-5.00", "-5.00")).status_code == 200
    finally:
        main._refresh_lock.release()
