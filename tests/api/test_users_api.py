import json
import logging
import sqlite3
import uuid
from contextlib import closing

import db
import main
import pytest
from case_files import case_eml
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from imap_fakes import FakeIMAP
from test_main import PASSWORD, USER, no_live_imap, query  # noqa: F401

NEW = {
    "first_name": " Alex ", "email": USER, "password": PASSWORD,
    "pending_folder": "transactions-pending", "processed_folder": "transactions-processed",
    "failed_folder": "transactions-failed",
}
OWNED = ("transactions", "investment_positions", "investment_accounts", "categories", "rules")


@pytest.fixture
def database(tmp_path, monkeypatch):
    """A database that has no user yet."""
    path = tmp_path / "new.db"
    monkeypatch.setattr(db, "DB_PATH", str(path))
    return path


@pytest.fixture
def client(database):
    return TestClient(main.app)


@pytest.fixture
def onboarded(client):
    response = client.post("/user", json=NEW)
    assert response.status_code == 201
    FakeIMAP.instances.clear()
    return response.json()


def saved(database):
    return query(database, "SELECT * FROM users")


def test_before_onboarding(client):
    assert client.get("/user").json() == {"user": None, "secret_key_configured": True}


def test_reports_a_missing_key(client, monkeypatch):
    monkeypatch.setenv("CHEDDAR_SECRET_KEY", "not a key")
    assert client.get("/user").json() == {"user": None, "secret_key_configured": False}


def test_create(client, database):
    response = client.post("/user", json=NEW)
    assert response.status_code == 201
    user = response.json()
    assert uuid.UUID(user["user_id"]).version == 4
    assert user["first_name"] == "Alex"
    assert "password" not in response.text and PASSWORD not in response.text
    assert client.get("/user").json()["user"] == user
    assert PASSWORD.encode() not in database.read_bytes()


def test_create_stamps_the_default_categories_and_later_rows(client, database):
    user_id = client.post("/user", json=NEW).json()["user_id"]
    assert query(database, "SELECT DISTINCT user_id FROM categories") == [(user_id,)]
    FakeIMAP.messages = {"1": case_eml("chase/card_alert"),
                         "2": case_eml("fidelity/position_summary")}
    assert client.post("/refresh").status_code == 200
    account = query(database, "SELECT account FROM investment_positions")[0][0]
    with closing(db.connect(str(database))) as conn, conn:
        db.set_account_friendly_name(conn, account, "Mine")
        conn.execute("INSERT INTO rules (name, position, conditions, actions, created_at)"
                     " VALUES ('r', 1, '[]', '{}', '2026-01-01')")
    for table in OWNED:
        assert query(database, f"SELECT DISTINCT user_id FROM {table}") == [(user_id,)], table


def test_second_user_is_409(client, onboarded, database):
    response = client.post("/user", json={**NEW, "first_name": "Sam"})
    assert response.status_code == 409
    assert saved(database)[0][1] == "Alex"
    assert FakeIMAP.instances == []


def test_user_created_meanwhile_is_409(client, database, monkeypatch):
    def already(*args):
        raise db.UserExistsError("a user already exists")

    monkeypatch.setattr(db, "create_user", already)
    assert client.post("/user", json=NEW).status_code == 409


def test_failed_claim_saves_nothing(client, database, monkeypatch):
    db.connect(str(database)).close()  # set the database up with the real tables
    monkeypatch.setattr(db, "_OWNED_TABLES", ("categories", "no_such_table"))
    monkeypatch.setattr(db, "_upgrade", lambda conn: None)
    monkeypatch.setattr(db, "_create_owner_triggers", lambda conn: None)
    assert client.post("/user", json=NEW).status_code == 500
    assert saved(database) == []
    assert query(database, "SELECT DISTINCT user_id FROM categories") == [(None,)]


@pytest.mark.parametrize(("field", "value"), [
    ("first_name", "  "), ("email", "alex"), ("password", ""),
    ("pending_folder", ""), ("pending_folder", 'a"b'), ("pending_folder", "a\\b"),
    ("pending_folder", "caf\u00e9"), ("user_id", "mine"),
])
def test_invalid_input_is_422_without_the_password(client, database, field, value):
    body = {**NEW, field: value}
    response = client.post("/user", json=body)
    assert response.status_code == 422
    assert PASSWORD not in response.text
    assert response.json()["detail"][0]["loc"] == ["body", field]
    assert FakeIMAP.instances == []


def test_unpaired_surrogate_is_422(client):
    body = json.dumps({**NEW, "first_name": "\ud800"})
    response = client.post("/user", content=body, headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert PASSWORD not in response.text


def test_body_that_is_not_an_object_is_not_echoed(client):
    response = client.post("/user", json=PASSWORD)
    assert response.status_code == 422
    assert PASSWORD not in response.text


def test_duplicate_folders_are_422(client, database):
    response = client.post("/user", json={**NEW, "failed_folder": "Transactions-Pending"})
    assert response.status_code == 422
    assert response.json()["detail"]["field"] == "failed_folder"
    assert saved(database) == []


@pytest.mark.parametrize(("setup", "status", "field", "text"), [
    ({"login_error": True}, 422, "password", "rejected the sign-in"),
    ({"missing": {"transactions-processed", "transactions-failed"}}, 422, "folders",
     "transactions-processed, transactions-failed"),
    ({"errors": {("select", None): OSError("timed out")}}, 502, None, "could not be reached"),
])
def test_failed_verification_saves_nothing(
        client, database, monkeypatch, setup, status, field, text):
    for name, value in setup.items():
        monkeypatch.setattr(FakeIMAP, name, value)
    response = client.post("/user", json=NEW)
    assert response.status_code == status
    detail = response.json()["detail"]
    assert detail["field"] == field
    assert text in detail["message"]
    assert PASSWORD not in response.text
    assert saved(database) == []


def test_missing_key_saves_nothing(client, database, monkeypatch):
    monkeypatch.delenv("CHEDDAR_SECRET_KEY")
    response = client.post("/user", json=NEW)
    assert response.status_code == 500
    assert "CHEDDAR_SECRET_KEY" in response.json()["detail"]["message"]
    assert saved(database) == []


def test_name_change_needs_neither_mail_nor_key(client, onboarded, monkeypatch):
    monkeypatch.delenv("CHEDDAR_SECRET_KEY")
    response = client.patch("/user", json={"first_name": "Sam", "email": USER, "password": ""})
    assert response.status_code == 200
    assert response.json() == {**onboarded, "first_name": "Sam"}
    assert FakeIMAP.instances == []


def test_blank_password_keeps_the_saved_one(client, onboarded, database):
    token = saved(database)[0][3]
    response = client.patch("/user", json={"pending_folder": "alerts"})
    assert response.status_code == 200
    assert response.json()["user_id"] == onboarded["user_id"]
    assert response.json()["pending_folder"] == "alerts"
    assert ("login", USER) in FakeIMAP.instances[0].calls
    assert saved(database)[0][3] == token


def test_new_email_and_password(client, onboarded, database):
    response = client.patch("/user", json={"email": "new@example.com", "password": "other-pw"})
    assert response.status_code == 200
    assert response.json()["email"] == "new@example.com"
    assert "other-pw" not in response.text
    assert b"other-pw" not in database.read_bytes()


def test_failed_change_saves_nothing(client, onboarded, database):
    before = saved(database)
    FakeIMAP.login_error = True
    assert client.patch("/user", json={"password": "wrong"}).status_code == 422
    assert client.patch("/user", json={"failed_folder": "transactions-pending"}).status_code == 422
    assert saved(database) == before


def test_changed_key_asks_for_the_password_again(client, onboarded, monkeypatch):
    monkeypatch.setenv("CHEDDAR_SECRET_KEY", Fernet.generate_key().decode())
    response = client.patch("/user", json={"pending_folder": "alerts"})
    assert response.status_code == 500
    assert response.json()["detail"]["field"] == "password"
    assert "enter the password again" in response.json()["detail"]["message"]
    assert client.patch("/user", json={"password": PASSWORD}).status_code == 200
    assert client.post("/refresh").status_code == 200


def test_change_without_a_user_is_404(client):
    assert client.patch("/user", json={"first_name": "Sam"}).status_code == 404


def test_database_failure_is_500(client, monkeypatch):
    def boom(*args, **kwargs):
        raise sqlite3.OperationalError("disk I/O error")

    monkeypatch.setattr(db, "connect", boom)
    assert client.get("/user").status_code == 500


def test_password_never_logged(client, caplog):
    caplog.set_level(logging.DEBUG)
    FakeIMAP.login_error = True
    client.post("/user", json=NEW)
    FakeIMAP.login_error = False
    client.post("/user", json=NEW)
    client.patch("/user", json={"password": PASSWORD})
    client.post("/user", json={**NEW, "email": "bad"})
    assert "created user" in caplog.text
    assert PASSWORD not in caplog.text
