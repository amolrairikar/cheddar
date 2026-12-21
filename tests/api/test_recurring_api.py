"""Recurrence rules on transactions and the monthly recurring endpoint."""

import logging
import sqlite3
from datetime import UTC, date, datetime

import db
import main
import pytest
from fastapi.testclient import TestClient
from routers import recurring as recurring_router
from test_main import (  # noqa: F401
    database,
    no_live_imap,
    patch,
    stored,
)
from test_review_api import create

TODAY = date(2026, 12, 21)
MONTHLY = {"frequency": "monthly", "end": {"type": "never"}}


@pytest.fixture
def client():
    return TestClient(main.app)


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    monkeypatch.setattr(recurring_router, "_today", lambda: TODAY)


def make(client, merchant="Netflix", amount="15.49", day="2026-11-05", **kwargs):
    body = create(client, merchant=merchant, amount=amount, transaction_date=day, **kwargs).json()
    return body["id"]


def history(client):
    return [make(client, day=f"2026-{m:02d}-05") for m in (9, 10, 11)]


def recurring(client, month="2026-12"):
    response = client.get("/recurring", params={"month": month})
    assert response.status_code == 200
    return response.json()


def member_ids(client, holder):
    return [t["id"] for t in stored(client) if t["recurring_transaction_id"] == holder]


# ---- setting a rule ----

def test_set_a_preset_rule(client):
    tid = make(client, day="2026-12-14")
    response = patch(client, tid, {"recurrence": MONTHLY})
    assert response.status_code == 200
    assert response.json()["recurrence"] == {
        "frequency": "monthly", "interval": None, "nth_weekday": None,
        "end": {"type": "never"}, "amount": None, "anchor_date": "2026-12-14"}
    assert response.json()["recurring_transaction_id"] == tid


def test_set_a_rule_with_an_amount_and_ends(client):
    tid = make(client)
    rule = {**MONTHLY, "amount": "15.49", "end": {"type": "on_date", "date": "2027-01-31"}}
    assert patch(client, tid, {"recurrence": rule}).json()["recurrence"]["amount"] == "15.49"
    rule["end"] = {"type": "after_count", "count": 12}
    got = patch(client, tid, {"recurrence": rule}).json()["recurrence"]
    assert got["end"] == {"type": "after_count", "count": 12}


def test_set_a_custom_rule(client):
    tid = make(client)
    rule = {"frequency": "custom", "nth_weekday": {"nth": 4, "weekday": "thursday"},
            "end": {"type": "never"}}
    assert patch(client, tid, {"recurrence": rule}).json()["recurrence"]["nth_weekday"] == {
        "nth": 4, "weekday": "thursday"}
    rule = {"frequency": "custom", "interval": {"every": 3, "unit": "weeks"}, "end": {"type": "never"}}
    got = patch(client, tid, {"recurrence": rule}).json()["recurrence"]
    assert (got["interval"], got["nth_weekday"]) == ({"every": 3, "unit": "weeks"}, None)


def test_history_becomes_recurring(client):
    a, b, c = history(client)
    other = make(client, merchant="Hulu")
    patch(client, c, {"recurrence": MONTHLY})
    items = {t["id"]: t for t in stored(client)}
    assert [items[i]["recurring_transaction_id"] for i in (a, b, c, other)] == [c, c, c, None]
    assert items[a]["recurrence"] is None and items[c]["recurrence"] is not None


def test_replace_a_rule(client):
    tid = make(client)
    patch(client, tid, {"recurrence": MONTHLY})
    got = patch(client, tid, {"recurrence": {"frequency": "weekly", "end": {"type": "never"}}})
    assert got.json()["recurrence"]["frequency"] == "weekly"


def test_price_change_by_resetting_the_amount(client):
    a, b, c = history(client)
    patch(client, c, {"recurrence": {**MONTHLY, "amount": "15.49"}})
    assert member_ids(client, c) == [a, b, c]
    patch(client, c, {"recurrence": {**MONTHLY, "amount": "17.99"}})
    assert member_ids(client, c) == [c]


def test_clear_a_rule(client):
    _a, _b, c = history(client)
    patch(client, c, {"recurrence": MONTHLY})
    response = patch(client, c, {"recurrence": None})
    assert response.status_code == 200
    assert (response.json()["recurrence"], response.json()["recurring_transaction_id"]) == (None, None)
    assert member_ids(client, c) == []
    assert recurring(client, "2026-11")["occurrences"] == []


def test_other_edits_keep_the_rule(client):
    tid = make(client)
    patch(client, tid, {"recurrence": MONTHLY})
    got = patch(client, tid, {"notes": "hi"}).json()
    assert got["recurrence"]["frequency"] == "monthly"


def test_new_transactions_join_a_rule(client):
    tid = make(client)
    patch(client, tid, {"recurrence": MONTHLY})
    later = create(client, merchant="Netflix", amount="15.49", transaction_date="2026-12-05")
    assert later.json()["recurring_transaction_id"] == tid and later.json()["recurrence"] is None


def test_default_has_no_rule(client):
    make(client)
    [t] = stored(client)
    assert (t["recurrence"], t["recurring_transaction_id"]) == (None, None)


# ---- unlinking ----

def test_unlink_a_member_and_it_stays_unlinked(client):
    a, b, c = history(client)
    patch(client, c, {"recurrence": MONTHLY})
    response = patch(client, a, {"recurring_transaction_id": None})
    assert response.status_code == 200 and response.json()["recurring_transaction_id"] is None
    patch(client, a, {"notes": "x", "merchant": "Netflix"})
    assert member_ids(client, c) == [b, c]


def test_cannot_unlink_the_holder(client):
    tid = make(client)
    patch(client, tid, {"recurrence": MONTHLY})
    response = patch(client, tid, {"recurring_transaction_id": None})
    assert response.status_code == 422 and "holds the rule" in response.json()["detail"]
    assert stored(client)[0]["recurrence"] is not None


def test_cannot_unlink_a_non_member(client):
    tid = make(client)
    response = patch(client, tid, {"recurring_transaction_id": None})
    assert response.status_code == 422 and "not part of" in response.json()["detail"]


def test_cannot_link_by_id(client):
    tid = make(client)
    assert patch(client, tid, {"recurring_transaction_id": 3}).status_code == 422


# ---- invalid rules ----

@pytest.mark.parametrize("rule", [
    {"frequency": "fortnightly", "end": {"type": "never"}},
    {"frequency": "monthly"},
    {"frequency": "custom", "end": {"type": "never"}},
    {"frequency": "custom", "end": {"type": "never"}, "interval": {"every": 2, "unit": "days"},
     "nth_weekday": {"nth": 1, "weekday": "monday"}},
    {"frequency": "monthly", "end": {"type": "never"}, "interval": {"every": 2, "unit": "days"}},
    {**MONTHLY, "anchor_date": "2026-12-14"},
    {**MONTHLY, "amount": "0"},
    {**MONTHLY, "amount": "-5"},
    {"frequency": "custom", "end": {"type": "never"}, "interval": {"every": 0, "unit": "days"}},
    {"frequency": "custom", "end": {"type": "never"}, "interval": {"every": 100, "unit": "days"}},
    {"frequency": "custom", "end": {"type": "never"}, "interval": {"every": 2, "unit": "decades"}},
    {"frequency": "custom", "end": {"type": "never"}, "nth_weekday": {"nth": 5, "weekday": "monday"}},
    {"frequency": "custom", "end": {"type": "never"}, "nth_weekday": {"nth": 1, "weekday": "funday"}},
    {"frequency": "monthly", "end": {"type": "after_count", "count": 1}},
    {"frequency": "monthly", "end": {"type": "after_count", "count": True}},
    {"frequency": "monthly", "end": {"type": "after_count"}},
    {"frequency": "monthly", "end": {"type": "on_date"}},
    {"frequency": "monthly", "end": {"type": "on_date", "date": "2027-02-30"}},
    {"frequency": "monthly", "end": {"type": "on_date", "date": "Jan 1"}},
    {"frequency": "monthly", "end": {"type": "never", "count": 3}},
    {"frequency": "monthly", "end": {"type": "after_count", "count": 3, "date": "2027-01-01"}},
])
def test_invalid_rule_is_rejected_and_changes_nothing(client, rule):
    tid = make(client)
    response = patch(client, tid, {"recurrence": rule, "notes": "should not stick"})
    assert response.status_code == 422
    assert stored(client)[0]["recurrence"] is None and stored(client)[0]["notes"] is None


def test_unknown_or_deleted_transaction_is_404(client):
    assert patch(client, 99, {"recurrence": MONTHLY}).status_code == 404
    assert patch(client, 99, {"recurring_transaction_id": None}).status_code == 404
    tid = make(client)
    client.request("DELETE", "/transactions", json={"ids": [tid]})
    assert patch(client, tid, {"recurrence": MONTHLY}).status_code == 404


# ---- split ----

def test_split_keeps_the_rule_on_the_first_part(client):
    _a, _b, c = history(client)
    patch(client, c, {"recurrence": MONTHLY})
    parts = [
        {"merchant": "Netflix", "amount": "10", "transaction_type": "Expense", "transaction_date": "2026-11-05"},
        {"merchant": "Gift", "amount": "5.49", "transaction_type": "Expense", "transaction_date": "2026-11-05"},
    ]
    response = client.post(f"/transactions/{c}/split", json={"parts": parts})
    first, second = response.json()["transactions"]
    assert first["recurrence"] is not None and second["recurring_transaction_id"] is None


# ---- GET /recurring ----

def test_occurrences_of_a_month(client):
    tid = make(client, merchant="Allstate", amount="412", day="2026-11-15")
    patch(client, tid, {"recurrence": MONTHLY})
    got = recurring(client)
    assert (got["month"], got["today"], got["grace_days"]) == ("2026-12", "2026-12-21", 3)
    [o] = got["occurrences"]
    assert (o["expected_date"], o["recurring_transaction_id"], o["merchant"]) == ("2026-12-15", tid, "Allstate")
    assert (o["status"], o["posted_date"], o["matched_transaction_id"], o["matched_amount"]) == (
        "late", None, None, None)
    assert o["recurrence"]["anchor_date"] == "2026-11-15"
    assert got["summary"] == {"on_time": 0, "late": 1, "pending": 0, "expected_out": "412", "expected_in": "0"}


def test_the_mockup_month(client):
    rent = make(client, merchant="Rent", amount="1850", day="2026-12-01")
    patch(client, rent, {"recurrence": MONTHLY})
    gym = make(client, merchant="Gym", amount="29", day="2026-12-04")
    patch(client, gym, {"recurrence": {"frequency": "biweekly", "end": {"type": "never"}}})
    make(client, merchant="Gym", amount="29", day="2026-12-23")
    pay = make(client, merchant="Payroll", amount="3200", day="2026-12-11", transaction_type="Income")
    patch(client, pay, {"recurrence": {"frequency": "biweekly", "end": {"type": "never"}}})
    prime = make(client, merchant="Prime", amount="139", day="2025-12-19")
    patch(client, prime, {"recurrence": {"frequency": "yearly", "end": {"type": "never"}}})
    by = {(o["merchant"], o["expected_date"]): o["status"] for o in recurring(client)["occurrences"]}
    assert by == {("Rent", "2026-12-01"): "on_time", ("Gym", "2026-12-04"): "on_time",
                  ("Gym", "2026-12-18"): "late", ("Payroll", "2026-12-11"): "on_time",
                  ("Payroll", "2026-12-25"): "pending", ("Prime", "2026-12-19"): "pending"}


def test_two_recurring_transactions_from_one_merchant(client):
    ids = [make(client, merchant="Apple", amount=a, day="2026-11-03") for a in ("9.99", "6.99")]
    for tid, amount in zip(ids, ("9.99", "6.99"), strict=True):
        patch(client, tid, {"recurrence": {**MONTHLY, "amount": amount}})
    got = recurring(client, "2026-11")["occurrences"]
    assert [(o["recurring_transaction_id"], o["matched_amount"]) for o in got] == [(ids[0], "9.99"), (ids[1], "6.99")]


def test_deleted_holder_is_excluded_and_returns_on_restore(client):
    tid = make(client, day="2026-12-01")
    patch(client, tid, {"recurrence": MONTHLY})
    client.request("DELETE", "/transactions", json={"ids": [tid]})
    assert recurring(client)["occurrences"] == []
    client.post("/transactions/restore", json={"ids": [tid]})
    assert len(recurring(client)["occurrences"]) == 1


def test_past_and_future_months(client):
    _a, _b, c = history(client)
    patch(client, c, {"recurrence": MONTHLY})
    assert recurring(client, "2026-10")["occurrences"][0]["status"] == "on_time"
    assert recurring(client, "2027-03")["occurrences"][0]["status"] == "pending"
    assert recurring(client, "2026-08")["occurrences"] == []


def test_empty_database(client):
    assert recurring(client)["summary"] == {
        "on_time": 0, "late": 0, "pending": 0, "expected_out": "0", "expected_in": "0"}


@pytest.mark.parametrize("params", [{}, {"month": "2026-13"}, {"month": "December"},
                                    {"month": "2026-1"}, {"month": "1899-12"}, {"month": "2200-01"}])
def test_bad_month_is_422(client, params):
    assert client.get("/recurring", params=params).status_code == 422


def test_extreme_months_work(client):
    tid = make(client)
    patch(client, tid, {"recurrence": {"frequency": "weekly", "end": {"type": "never"}}})
    assert recurring(client, "2199-12")["occurrences"]
    assert recurring(client, "1900-01")["occurrences"] == []


def test_real_clock_is_used_by_default(client, monkeypatch):
    monkeypatch.undo()
    monkeypatch.delenv("CHEDDAR_TODAY", raising=False)
    assert recurring(client)["today"] == recurring_router._today().isoformat()
    assert recurring_router._today() == datetime.now(UTC).date()


def test_the_date_can_be_pinned_by_the_environment(client, monkeypatch):
    monkeypatch.undo()
    monkeypatch.setenv("CHEDDAR_TODAY", "2026-12-19")
    assert recurring(client)["today"] == "2026-12-19"


# ---- logging and errors ----

def test_database_errors_are_500(client, monkeypatch, caplog):
    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("attempt to write a readonly database")

    monkeypatch.setattr(db, "connect", boom)
    response = client.get("/recurring", params={"month": "2026-12"})
    assert response.status_code == 500
    assert response.json() == {"detail": "could not read recurring transactions from the database"}


def test_logs(client, caplog):
    caplog.set_level(logging.INFO, logger="cheddar")
    tid = make(client)
    patch(client, tid, {"recurring_transaction_id": None})
    recurring(client)
    text = caplog.text
    assert "unlink of transaction" in text and "listed 0 recurring occurrences for 2026-12" in text
    assert "Netflix" not in text
