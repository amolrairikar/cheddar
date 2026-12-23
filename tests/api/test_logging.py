import logging
import sqlite3
from contextlib import closing
from decimal import Decimal

import db
import main
import pytest
from case_files import case_eml
from email_parser.parsing.models import Transaction
from fastapi.testclient import TestClient
from imap_fakes import FakeIMAP
from logging_config import _HealthAccessFilter
from test_main import (  # noqa: F401
    PASSWORD,
    SECRET_KEY,
    database,
    no_live_imap,
)


@pytest.fixture
def client():
    return TestClient(main.app)


@pytest.fixture
def logs(caplog):
    caplog.set_level(logging.INFO, logger="cheddar")
    return caplog


def seed(path):
    with closing(db.connect(str(path))) as conn, conn:
        db.save_transaction(
            conn, Transaction("SECRET MERCHANT", Decimal("-12.34"), "Checking",
                              "2026-10-15T14:30:00+00:00"), "<m@x>")


def broken_db(monkeypatch):
    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("attempt to write a readonly database")

    monkeypatch.setattr(db, "connect", boom)


def records(logs, level):
    return [r for r in logs.records if r.levelno == level and r.name.startswith("cheddar")]


def test_refresh_progress_logged(client, logs):
    FakeIMAP.messages = {"1": case_eml("chase/card_alert")}
    assert client.post("/refresh").status_code == 200
    text = logs.text
    for expected in ("refresh started", "1 parsed, 0 failed", "persisted 1",
                     "moved 1 emails", "refresh finished"):
        assert expected in text
    assert PASSWORD not in text


def test_refresh_db_failure_logs_cause_and_keeps_response(client, logs, monkeypatch):
    FakeIMAP.messages = {"1": case_eml("chase/card_alert")}

    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("attempt to write a readonly database")

    monkeypatch.setattr(db, "save_transaction", boom)
    response = client.post("/refresh")
    assert response.status_code == 500
    assert response.json() == {"detail": "could not save results to the database"}
    (record,) = records(logs, logging.ERROR)
    assert "readonly database" in logs.text
    assert record.exc_info[0] is sqlite3.OperationalError


def test_refresh_loader_errors_logged(client, logs, monkeypatch):
    monkeypatch.delenv("CHEDDAR_SECRET_KEY")
    assert client.post("/refresh").status_code == 500
    assert any(r.exc_info for r in records(logs, logging.ERROR))
    logs.clear()
    monkeypatch.setenv("CHEDDAR_SECRET_KEY", SECRET_KEY)
    monkeypatch.setattr(FakeIMAP, "uid", lambda self, command, *args: ("NO", []))
    assert client.post("/refresh").status_code == 502
    assert any(r.exc_info for r in records(logs, logging.ERROR))
    assert PASSWORD not in logs.text


def test_concurrent_refresh_warns(client, logs):
    assert main._refresh_lock.acquire(blocking=False)
    try:
        assert client.post("/refresh").status_code == 409
    finally:
        main._refresh_lock.release()
    assert "another refresh is in progress" in " ".join(
        r.getMessage() for r in records(logs, logging.WARNING))


def test_transaction_endpoints_log_without_values(client, logs, database):  # noqa: F811
    seed(database)
    assert client.get("/transactions").status_code == 200
    assert client.patch("/transactions/1", json={"merchant": "NEW NAME"}).status_code == 200
    assert client.patch("/transactions/99", json={"merchant": "x"}).status_code == 404
    assert client.request("DELETE", "/transactions", json={"ids": [1, 5]}).status_code == 200
    assert client.get("/transactions?start_date=2026-02-01&end_date=2026-01-01").status_code == 422
    text = logs.text
    assert "listed 1 transactions" in text
    assert "updated transaction 1 (fields: merchant)" in text
    assert "transaction 99 not found" in text
    assert "deleted 1 transactions (1 not found)" in text
    assert "start_date is after end_date" in text
    assert "SECRET MERCHANT" not in text and "NEW NAME" not in text and "12.34" not in text


NEW_TRANSACTION = {"merchant": "SECRET SHOP", "amount": "45.67", "transaction_type": "Expense",
                   "transaction_date": "2026-12-19", "account": "Chase 1234"}


def test_new_endpoints_log_without_values(client, logs, database):  # noqa: F811
    seed(database)
    assert client.post("/transactions", json=NEW_TRANSACTION).status_code == 201
    assert client.post("/transactions", json={**NEW_TRANSACTION, "category": "Nope"}
                       ).status_code == 422
    assert client.patch("/transactions/1", json={"category": "Nope"}).status_code == 422
    assert client.request("DELETE", "/transactions", json={"ids": [1]}).status_code == 200
    assert client.post("/transactions/restore", json={"ids": [1, 9]}).status_code == 200
    assert client.get("/categories").status_code == 200
    assert client.post("/categories", json={"name": "SECRET PETS", "group": "Expenses"}).status_code == 201
    assert client.post("/categories", json={"name": "secret pets", "group": "Income"}
                       ).status_code == 409
    assert client.patch("/categories/SECRET PETS", json={"name": "SECRET CATS"}).status_code == 200
    assert client.patch("/categories/Nope", json={"color": "#112233"}).status_code == 404
    assert client.patch("/categories/SECRET CATS", json={"name": "Dining"}).status_code == 409
    assert client.delete("/categories/SECRET CATS").status_code == 204
    assert client.delete("/categories/Nope").status_code == 404
    text = logs.text
    assert "created transaction 2" in text
    assert "create rejected: unknown category" in text
    assert "update of transaction 1 rejected: unknown category" in text
    assert "restored 1 transactions (1 not found)" in text
    assert "listed 18 categories" in text
    assert "create category rejected: it already exists" in text
    assert "created category" in text
    assert "updated category" in text and "deleted category" in text
    assert "update category rejected: it does not exist" in text
    assert "update category rejected: the new name is taken" in text
    assert "delete category rejected: it does not exist" in text
    assert "SECRET" not in text and "45.67" not in text and "Nope" not in text


def test_positions_logged(client, logs):
    assert client.get("/positions").status_code == 200
    assert "listed 0 positions" in logs.text
    assert client.get("/positions?start_date=2026-02-01&end_date=2026-01-01").status_code == 422
    assert "start_date is after end_date" in logs.text


@pytest.mark.parametrize("call, detail", [
    (lambda c: c.get("/transactions"), "could not read transactions from the database"),
    (lambda c: c.patch("/transactions/1", json={"merchant": "x"}),
     "could not update the transaction in the database"),
    (lambda c: c.request("DELETE", "/transactions", json={"ids": [1]}),
     "could not delete transactions from the database"),
    (lambda c: c.post("/transactions/restore", json={"ids": [1]}),
     "could not restore transactions in the database"),
    (lambda c: c.post("/transactions", json=NEW_TRANSACTION),
     "could not create the transaction in the database"),
    (lambda c: c.get("/categories"), "could not read categories from the database"),
    (lambda c: c.post("/categories", json={"name": "Pets", "group": "Expenses"}),
     "could not add the category to the database"),
    (lambda c: c.patch("/categories/Dining", json={"color": "#112233"}),
     "could not update the category in the database"),
    (lambda c: c.delete("/categories/Dining"),
     "could not delete the category from the database"),
    (lambda c: c.get("/positions"), "could not read positions from the database"),
    (lambda c: c.put("/positions/accounts/A", json={"friendly_name": "x"}),
     "could not save the account name to the database"),
])
def test_endpoint_db_failures_log_cause(client, logs, monkeypatch, call, detail):
    broken_db(monkeypatch)
    response = call(client)
    assert response.status_code == 500
    assert response.json() == {"detail": detail}
    (record,) = records(logs, logging.ERROR)
    assert record.exc_info[0] is sqlite3.OperationalError


def access_record(method, path):
    return logging.LogRecord(
        "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:1", method, path, "1.1", 200), None)


def test_access_filter_drops_only_health():
    f = _HealthAccessFilter()
    assert not f.filter(access_record("GET", "/health"))
    assert f.filter(access_record("GET", "/transactions"))
    assert f.filter(access_record("POST", "/health"))
    assert f.filter(logging.LogRecord("uvicorn.access", logging.INFO, "", 0, "x", (), None))


def test_configure_logging_is_idempotent():
    from logging_config import configure_logging, get_logger
    configure_logging()
    configure_logging()
    assert len(get_logger().handlers) == 1
    assert sum(isinstance(f, _HealthAccessFilter)
               for f in logging.getLogger("uvicorn.access").filters) == 1
