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
    client.post("/categories", json={"name": "Hobbies"})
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
        "notes": "With Sam", "reviewed": False, "manual": True, "deleted_at": None}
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

def test_list_categories(client):
    response = client.get("/categories")
    assert response.status_code == 200
    items = response.json()["categories"]
    assert len(items) == 11
    assert [i["name"] for i in items] == sorted((i["name"] for i in items), key=str.casefold)
    assert {"name": "Dining", "color": "#e0742c"} in items


def test_category_without_color_lists_null(client):
    client.post("/categories", json={"name": "Pets"})
    assert {"name": "Pets", "color": None} in client.get("/categories").json()["categories"]


def test_create_category(client):
    response = client.post("/categories", json={"name": "  Pets  ", "color": "#a35fb5"})
    assert response.status_code == 201
    assert response.json() == {"name": "Pets", "color": "#a35fb5"}
    assert {"name": "Pets", "color": "#a35fb5"} in client.get("/categories").json()["categories"]


def test_create_category_without_color(client):
    assert client.post("/categories", json={"name": "Pets"}).json() == {
        "name": "Pets", "color": None}


@pytest.mark.parametrize("name", ["travel", "TRAVEL", " Travel "])
def test_create_duplicate_category_is_409(client, name):
    response = client.post("/categories", json={"name": name, "color": "#000000"})
    assert response.status_code == 409
    assert response.json() == {"detail": "category already exists"}
    assert {"name": "Travel", "color": "#4b5fc4"} in client.get("/categories").json()["categories"]


@pytest.mark.parametrize("body", [
    {"name": "   "}, {"name": ""}, {"name": "a" * 51}, {"name": "Pets", "color": "red"},
    {"name": "Pets", "color": "#12345"}, {"name": "Pets", "color": "#12345g"},
    {"name": "Pets", "color": "#1234567"}, {"name": "Pets", "id": 1}, {"color": "#000000"},
    {"name": 5}, {},
])
def test_create_category_invalid_is_422(client, body):
    assert client.post("/categories", json=body).status_code == 422
    assert len(client.get("/categories").json()["categories"]) == 11


def test_create_category_name_at_the_limit(client):
    assert client.post("/categories", json={"name": "a" * 50}).status_code == 201


def test_create_category_is_not_blocked_by_a_refresh(client):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert client.post("/categories", json={"name": "Pets"}).status_code == 201
    finally:
        main._refresh_lock.release()


def test_category_database_failures_are_500(client, monkeypatch):
    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "list_categories", boom)
    monkeypatch.setattr(db, "create_category", boom)
    response = client.get("/categories")
    assert response.status_code == 500
    assert response.json() == {"detail": "could not read categories from the database"}
    response = client.post("/categories", json={"name": "Pets"})
    assert response.status_code == 500
    assert response.json() == {"detail": "could not add the category to the database"}
