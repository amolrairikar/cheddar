import sqlite3
from contextlib import closing
from datetime import date as Date
from decimal import Decimal

import db
import pytest
from email_parser.parsing.models import InvestmentPosition, PositionSummary, Transaction


@pytest.fixture
def conn(tmp_path):
    with closing(db.connect(str(tmp_path / "t.db"))) as c:
        yield c


def tx(merchant="Trader Joe's", amount="-23.45", account="Chase 1234",
       timestamp="2026-10-29T22:01:51+00:00"):
    return Transaction(merchant, Decimal(amount), account, timestamp)


def pos(ticker="VTI", price="250.10", quantity="10.5000", date="2026-10-29"):
    return InvestmentPosition(ticker, Decimal(quantity), Decimal(price), Decimal("2626.05"),
                              "Fidelity 5678", "Brokerage", date)


def rows(conn, sql):
    return conn.execute(sql).fetchall()


def test_db_path_is_fixed():
    assert db.DB_PATH == "./cheddar.db"


def test_first_use_creates_file_and_tables(tmp_path):
    path = tmp_path / "new.db"
    with closing(db.connect(str(path))) as c:
        names = {r[0] for r in rows(c, "SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert path.exists()
    assert {"transactions", "transaction_tags", "investment_positions"} <= names


def test_existing_rows_survive_reopen(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c, c:
        db.save_transaction(c, tx(), "<a@x>")
    with closing(db.connect(path)) as c:
        assert rows(c, "SELECT count(*) FROM transactions") == [(1,)]


def test_connect_closes_connection_on_schema_error(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "SCHEMA", "THIS IS NOT SQL")
    with pytest.raises(sqlite3.Error):
        db.connect(str(tmp_path / "bad.db"))


def test_connect_fails_for_unwritable_path(tmp_path):
    with pytest.raises(sqlite3.OperationalError):
        db.connect(str(tmp_path / "missing-dir" / "t.db"))


def test_transaction_mapping_and_empty_fields(conn):
    db.save_transaction(conn, tx(), "<abc@mail.example.com>")
    assert rows(conn, "SELECT source_email_id, original_merchant, original_amount,"
                      " original_account_name, friendly_account_name, transaction_timestamp,"
                      " category, transaction_type FROM transactions") == [
        ("<abc@mail.example.com>", "Trader Joe's", "-23.45", "Chase 1234", None,
         "2026-10-29T22:01:51+00:00", None, None)]
    assert rows(conn, "SELECT count(*) FROM transaction_tags") == [(0,)]


def test_amount_precision_preserved(conn):
    db.save_transaction(conn, tx(amount="0.10"), "<a@x>")
    assert rows(conn, "SELECT original_amount FROM transactions") == [("0.10",)]


def test_same_email_saved_again_keeps_first_values(conn):
    db.save_transaction(conn, tx(merchant="First"), "<a@x>")
    db.save_transaction(conn, tx(merchant="Second"), "<a@x>")
    assert rows(conn, "SELECT original_merchant FROM transactions") == [("First",)]


def test_identical_details_from_different_emails_both_stored(conn):
    db.save_transaction(conn, tx(), "<a@x>")
    db.save_transaction(conn, tx(), "<b@x>")
    assert rows(conn, "SELECT count(*) FROM transactions") == [(2,)]


def test_missing_source_email_id_rejected(conn):
    with pytest.raises(ValueError, match="source email id"):
        db.save_transaction(conn, tx(), None)  # ty: ignore[invalid-argument-type]
    assert rows(conn, "SELECT count(*) FROM transactions") == [(0,)]


def test_positions_saved_without_balance(conn):
    summary = PositionSummary("Fidelity 5678", "2026-10-29", Decimal(5000),
                              (pos("VTI"), pos("VXUS")))
    db.save_position_summary(conn, summary)
    assert rows(conn, "SELECT ticker, quantity, price, value, account, account_type,"
                      " snapshot_date FROM investment_positions ORDER BY ticker") == [
        ("VTI", "10.5000", "250.10", "2626.05", "Fidelity 5678", "Brokerage", "2026-10-29"),
        ("VXUS", "10.5000", "250.10", "2626.05", "Fidelity 5678", "Brokerage", "2026-10-29")]
    columns = {r[1] for r in rows(conn, "PRAGMA table_info(investment_positions)")}
    assert "balance" not in columns


def test_resaving_position_replaces_values(conn):
    for price in ("250.10", "260.00"):
        db.save_position_summary(conn, PositionSummary("Fidelity 5678", "2026-10-29",
                                                       Decimal(1), (pos(price=price),)))
    assert rows(conn, "SELECT price FROM investment_positions") == [("260.00",)]


def test_same_ticker_on_another_date_is_separate(conn):
    for date in ("2026-10-29", "2026-10-30"):
        db.save_position_summary(conn, PositionSummary("Fidelity 5678", date,
                                                       Decimal(1), (pos(date=date),)))
    assert rows(conn, "SELECT count(*) FROM investment_positions") == [(2,)]


def test_transaction_type_constraint(conn):
    db.save_transaction(conn, tx(), "<a@x>")
    conn.execute("UPDATE transactions SET transaction_type = 'Income'")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("UPDATE transactions SET transaction_type = 'Gift'")


def test_tags_multiple_unique_and_cascade(conn):
    db.save_transaction(conn, tx(), "<a@x>")
    tid = rows(conn, "SELECT id FROM transactions")[0][0]
    for tag in ("vacation", "shared"):
        conn.execute("INSERT INTO transaction_tags VALUES (?, ?)", (tid, tag))
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO transaction_tags VALUES (?, ?)", (tid, "vacation"))
    assert rows(conn, "SELECT count(*) FROM transaction_tags") == [(2,)]
    conn.execute("DELETE FROM transactions WHERE id = ?", (tid,))
    assert rows(conn, "SELECT count(*) FROM transaction_tags") == [(0,)]


def test_failed_save_rolls_back(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c:
        with pytest.raises(ValueError), c:
            db.save_transaction(c, tx(), "<a@x>")
            db.save_transaction(c, tx(), "<b@x>")
            db.save_transaction(c, tx(), None)  # ty: ignore[invalid-argument-type]
        assert rows(c, "SELECT count(*) FROM transactions") == [(0,)]


OLD_SCHEMA = """
CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    source_email_id TEXT NOT NULL UNIQUE,
    original_merchant TEXT NOT NULL,
    original_amount TEXT NOT NULL,
    account TEXT NOT NULL,
    transaction_timestamp TEXT NOT NULL,
    category TEXT,
    transaction_type TEXT CHECK (transaction_type IN ('Income', 'Expense'))
);
"""


def seed(conn, count=3):
    for n in range(count):
        db.save_transaction(conn, tx(merchant=f"M{n}"), f"<{n}@x>")


def test_fresh_database_has_deleted_at_column(conn):
    columns = [r[1] for r in rows(conn, "PRAGMA table_info(transactions)")]
    assert "deleted_at" in columns


def test_older_database_is_upgraded_in_place(tmp_path):
    path = str(tmp_path / "old.db")
    with closing(sqlite3.connect(path)) as old, old:
        old.executescript(OLD_SCHEMA)
        old.executemany(
            "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
            " account, transaction_timestamp) VALUES (?, 'M', '1.00', 'A', 'T')",
            [("<1@x>",), ("<2@x>",)],
        )
    with closing(db.connect(path)) as c:
        assert rows(c, "SELECT source_email_id, deleted_at FROM transactions ORDER BY id") == [
            ("<1@x>", None), ("<2@x>", None)]
    with closing(db.connect(path)) as c:
        assert rows(c, "SELECT count(*) FROM transactions") == [(2,)]


def test_older_database_account_column_is_renamed(tmp_path):
    path = str(tmp_path / "old.db")
    with closing(sqlite3.connect(path)) as old, old:
        old.executescript(OLD_SCHEMA)
        old.execute(
            "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
            " account, transaction_timestamp) VALUES ('<1@x>', 'M', '1.00', 'Chase 1234', 'T')")
    for _ in range(2):
        with closing(db.connect(path)) as c:
            columns = [r[1] for r in rows(c, "PRAGMA table_info(transactions)")]
            assert "account" not in columns
            assert rows(c, "SELECT original_account_name, friendly_account_name"
                           " FROM transactions") == [("Chase 1234", None)]


def test_new_transaction_is_active(conn):
    seed(conn, 1)
    assert rows(conn, "SELECT deleted_at FROM transactions") == [(None,)]


def test_soft_delete_some_and_missing(conn):
    seed(conn)
    assert db.soft_delete_transactions(conn, [1, 3, 99]) == [1, 3]
    assert rows(conn, "SELECT id FROM transactions WHERE deleted_at IS NOT NULL ORDER BY id") == [
        (1,), (3,)]


def test_soft_delete_keeps_values_and_tags(conn):
    seed(conn, 1)
    conn.execute("INSERT INTO transaction_tags VALUES (1, 'vacation')")
    db.soft_delete_transactions(conn, [1])
    assert rows(conn, "SELECT original_merchant, source_email_id FROM transactions") == [
        ("M0", "<0@x>")]
    assert rows(conn, "SELECT tag FROM transaction_tags") == [("vacation",)]


def test_soft_delete_twice_keeps_first_time(conn):
    seed(conn, 1)
    assert db.soft_delete_transactions(conn, [1]) == [1]
    first = rows(conn, "SELECT deleted_at FROM transactions")
    assert db.soft_delete_transactions(conn, [1]) == []
    assert rows(conn, "SELECT deleted_at FROM transactions") == first


def test_soft_delete_duplicate_ids_and_empty(conn):
    seed(conn, 1)
    assert db.soft_delete_transactions(conn, [1, 1]) == [1]
    assert db.soft_delete_transactions(conn, []) == []


def test_list_active_and_deleted(conn):
    seed(conn)
    db.soft_delete_transactions(conn, [2])
    assert [t["id"] for t in db.list_transactions(conn, deleted=False)] == [1, 3]
    listed = db.list_transactions(conn, deleted=True)
    assert [t["id"] for t in listed] == [2]
    assert listed[0]["deleted_at"] is not None
    assert listed[0]["original_merchant"] == "M1"


def test_list_includes_tags(conn):
    seed(conn, 2)
    conn.executemany("INSERT INTO transaction_tags VALUES (?, ?)",
                     [(1, "vacation"), (1, "shared")])
    listed = db.list_transactions(conn, deleted=False)
    assert listed[0]["tags"] == ["shared", "vacation"]
    assert listed[1]["tags"] == []


def test_list_empty(conn):
    assert db.list_transactions(conn, deleted=False) == []


def test_soft_deleted_transaction_is_not_reimported(conn):
    seed(conn, 1)
    db.soft_delete_transactions(conn, [1])
    db.save_transaction(conn, tx(merchant="Other"), "<0@x>")
    assert rows(conn, "SELECT original_merchant, deleted_at IS NOT NULL FROM transactions") == [
        ("M0", 1)]


def test_database_without_edit_columns_is_upgraded(tmp_path):
    path = str(tmp_path / "old.db")
    with closing(sqlite3.connect(path)) as old, old:
        old.executescript(OLD_SCHEMA)
        old.execute("ALTER TABLE transactions ADD COLUMN deleted_at TEXT")
        old.execute(
            "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
            " account, transaction_timestamp, deleted_at) VALUES ('<1@x>', 'M', '1.00', 'A',"
            " 'T', 'D')")
    for _ in range(2):
        with closing(db.connect(path)) as c:
            assert rows(c, "SELECT original_merchant, deleted_at, merchant, amount"
                           " FROM transactions") == [("M", "D", None, None)]


def ids(conn, **filters):
    return [t["id"] for t in db.list_transactions(conn, False, **filters)]


def updated(conn, transaction_id, changes):
    item = db.update_transaction(conn, transaction_id, changes)
    assert item is not None
    return item


def test_update_set_and_revert(conn):
    seed(conn, 1)
    item = updated(conn, 1, {"merchant": "New", "amount": "0.10"})
    assert (item["merchant"], item["amount"]) == ("New", "0.10")
    assert (item["original_merchant"], item["original_amount"]) == ("M0", "-23.45")
    item = updated(conn, 1, {"merchant": None, "amount": None})
    assert (item["merchant"], item["amount"]) == ("M0", "-23.45")


def test_update_tags_only_touches_that_transaction(conn):
    seed(conn, 2)
    db.update_transaction(conn, 2, {"tags": ["keep"]})
    assert updated(conn, 1, {"tags": ["b", "a", "b"]})["tags"] == ["a", "b"]
    assert updated(conn, 1, {})["tags"] == ["a", "b"]
    assert updated(conn, 1, {"tags": []})["tags"] == []
    assert rows(conn, "SELECT * FROM transaction_tags") == [(2, "keep")]


def test_update_missing_or_deleted_returns_none(conn):
    seed(conn, 1)
    assert db.update_transaction(conn, 9, {"tags": ["a"]}) is None
    db.soft_delete_transactions(conn, [1])
    assert db.update_transaction(conn, 1, {"category": "Travel", "tags": ["a"]}) is None
    assert rows(conn, "SELECT category FROM transactions") == [(None,)]
    assert rows(conn, "SELECT count(*) FROM transaction_tags") == [(0,)]


def test_update_rejects_protected_columns(conn):
    seed(conn, 1)
    for column in ("account", "original_account_name", "friendly_account_name"):
        with pytest.raises(ValueError, match="account"):
            db.update_transaction(conn, 1, {column: "Other"})


def test_resaving_same_email_keeps_edits(conn):
    seed(conn, 1)
    edited = db.update_transaction(
        conn, 1, {"merchant": "New", "amount": "1", "category": "Travel",
                  "transaction_type": "Income", "tags": ["t"]})
    db.save_transaction(conn, tx(merchant="Reimported"), "<0@x>")
    assert db.list_transactions(conn, deleted=False) == [edited]


def test_filter_dates_are_inclusive_utc_days(conn):
    stamps = ["2026-09-30T23:59:59+00:00", "2026-10-01T00:00:00+00:00",
              "2026-10-31T23:59:59+00:00", "2026-11-01T00:00:00+00:00"]
    for n, stamp in enumerate(stamps):
        db.save_transaction(conn, tx(timestamp=stamp), f"<{n}@x>")
    assert ids(conn, start_date=Date(2026, 10, 1), end_date=Date(2026, 10, 31)) == [2, 3]
    assert ids(conn, start_date=Date(2026, 10, 31)) == [3, 4]
    assert ids(conn, end_date=Date(2026, 10, 1)) == [1, 2]


def test_filter_text_ignores_case_beyond_ascii_and_is_literal(conn):
    db.save_transaction(conn, tx(merchant="CAFÉ 100%_OFF", account="Épargne"), "<a@x>")
    db.save_transaction(conn, tx(merchant="Cafe 100 XOFF"), "<b@x>")
    db.create_category(conn, "Straße", None, "Expenses")
    db.update_transaction(conn, 1, {"category": "Straße", "tags": ["Été"]})
    assert ids(conn, merchants=["café"]) == [1]
    assert ids(conn, merchants=["%_"]) == [1]
    assert ids(conn, original_account_names=["épargne"]) == [1]
    assert ids(conn, categories=["STRASSE"]) == [1]  # NULL category never matches
    assert ids(conn, tags=["été"]) == [1]
    assert ids(conn, merchants=["' OR 1=1 --"]) == []


def test_filters_combine(conn):
    seed(conn)
    db.update_transaction(conn, 1, {"transaction_type": "Expense", "tags": ["a", "b"]})
    db.update_transaction(conn, 2, {"transaction_type": "Income", "tags": ["b"]})
    assert ids(conn, tags=["a", "b"]) == [1, 2]
    assert ids(conn, tags=["b"], transaction_types=["Income"]) == [2]
    assert ids(conn, merchants=["m0", "m1"], transaction_types=["Expense"]) == [1]
    assert ids(conn, tags=[]) == [1, 2, 3]


def position(account, ticker, snapshot, price="10.00"):
    return InvestmentPosition(ticker, Decimal("1.5000"), Decimal(price), Decimal("15.00"),
                              account, "1", snapshot)


def save_positions(conn, *positions):
    for p in positions:
        db.save_position_summary(conn, PositionSummary(
            p.account, p.snapshot_date, Decimal(0), (p,)))


def listed(conn, **dates):
    return [(p["account"], p["ticker"], p["snapshot_date"])
            for p in db.list_positions(conn, **dates)]


def test_positions_empty(conn):
    assert db.list_positions(conn) == []


def test_positions_latest_snapshot_per_account(conn):
    save_positions(
        conn,
        position("A", "VTI", "2026-11-20T21:00:00+00:00"),
        position("A", "VXUS", "2026-11-20T21:00:00+00:00"),
        position("A", "VTI", "2026-11-22T21:00:00+00:00"),  # VXUS dropped from newest
        position("B", "BND", "2026-11-25T21:00:00+00:00"),
        position("B", "BND", "2026-11-10T21:00:00+00:00"),
    )
    assert listed(conn) == [
        ("A", "VTI", "2026-11-22T21:00:00+00:00"),
        ("B", "BND", "2026-11-25T21:00:00+00:00"),
    ]


def test_positions_same_day_uses_latest_time(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T14:00:00+00:00"),
                   position("A", "VXUS", "2026-11-20T21:00:00+00:00"))
    assert listed(conn) == [("A", "VXUS", "2026-11-20T21:00:00+00:00")]


def test_positions_keep_stored_precision(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"))
    [item] = db.list_positions(conn)
    assert item == {"ticker": "VTI", "quantity": "1.5000", "price": "10.00", "value": "15.00",
                    "account": "A", "account_type": "1",
                    "snapshot_date": "2026-11-20T21:00:00+00:00",
                    "account_friendly_name": None}


def test_positions_date_range_lists_all_snapshots_inclusively(conn):
    days = ["2026-10-31T23:59:59+00:00", "2026-11-01T00:00:00+00:00",
            "2026-11-30T23:59:59+00:00", "2026-12-01T00:00:00+00:00"]
    save_positions(conn, *(position("A", "VTI", d) for d in days))
    assert [r[2] for r in listed(conn, start_date=Date(2026, 11, 1),
                                 end_date=Date(2026, 11, 30))] == days[1:3]
    assert [r[2] for r in listed(conn, start_date=Date(2026, 11, 30))] == days[2:]
    assert [r[2] for r in listed(conn, end_date=Date(2026, 11, 1))] == days[:2]
    assert listed(conn, start_date=Date(2027, 1, 1)) == []


def test_positions_ordered_by_account_date_ticker(conn):
    save_positions(
        conn,
        position("B", "AAA", "2026-11-01T00:00:00+00:00"),
        position("A", "ZZZ", "2026-11-02T00:00:00+00:00"),
        position("A", "BBB", "2026-11-02T00:00:00+00:00"),
        position("A", "CCC", "2026-11-01T00:00:00+00:00"),
    )
    assert [r[:2] for r in listed(conn, start_date=Date(2026, 11, 1))] == [
        ("A", "CCC"), ("A", "BBB"), ("A", "ZZZ"), ("B", "AAA")]


def test_fresh_database_has_account_names_table(conn):
    assert rows(conn, "SELECT account, friendly_name FROM investment_accounts") == []


def test_older_database_without_account_names_is_upgraded(tmp_path):
    path = tmp_path / "old.db"
    with closing(sqlite3.connect(path)) as old:
        old.execute(
            "CREATE TABLE investment_positions (ticker TEXT NOT NULL, quantity TEXT NOT NULL,"
            " price TEXT NOT NULL, value TEXT NOT NULL, account TEXT NOT NULL,"
            " account_type TEXT NOT NULL, snapshot_date TEXT NOT NULL,"
            " PRIMARY KEY (account, ticker, snapshot_date))")
        old.execute("INSERT INTO investment_positions VALUES"
                    " ('VTI', '1', '2', '2', 'A', '1', '2026-11-20T21:00:00+00:00')")
        old.commit()
    with closing(db.connect(str(path))) as c:
        assert listed(c) == [("A", "VTI", "2026-11-20T21:00:00+00:00")]
        assert db.list_positions(c)[0]["account_friendly_name"] is None


def friendly_names(conn):
    return {p["account"]: p["account_friendly_name"] for p in db.list_positions(conn)}


def test_friendly_name_set_replaced_and_cleared(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"))
    assert friendly_names(conn) == {"A": None}
    assert db.set_account_friendly_name(conn, "A", "Roth IRA") is True
    assert friendly_names(conn) == {"A": "Roth IRA"}
    db.set_account_friendly_name(conn, "A", "Brokerage")
    assert friendly_names(conn) == {"A": "Brokerage"}
    assert rows(conn, "SELECT count(*) FROM investment_accounts") == [(1,)]
    db.set_account_friendly_name(conn, "A", None)
    assert friendly_names(conn) == {"A": None}
    assert rows(conn, "SELECT count(*) FROM investment_accounts") == [(0,)]


@pytest.mark.parametrize("blank", ["", "   ", None])
def test_friendly_name_blank_clears(conn, blank):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"))
    db.set_account_friendly_name(conn, "A", "Roth IRA")
    db.set_account_friendly_name(conn, "A", blank)
    assert friendly_names(conn) == {"A": None}


def test_friendly_name_is_trimmed(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"))
    db.set_account_friendly_name(conn, "A", "  Roth IRA  ")
    assert friendly_names(conn) == {"A": "Roth IRA"}


def test_friendly_name_for_unknown_account_is_refused(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"))
    assert db.set_account_friendly_name(conn, "B", "Roth IRA") is False
    assert db.set_account_friendly_name(conn, "B", None) is False
    assert rows(conn, "SELECT count(*) FROM investment_accounts") == [(0,)]


def test_friendly_name_only_applies_to_its_account(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00"),
                   position("B", "VTI", "2026-11-20T21:00:00+00:00"))
    db.set_account_friendly_name(conn, "A", "Roth IRA")
    assert friendly_names(conn) == {"A": "Roth IRA", "B": None}


def test_friendly_name_in_default_and_date_range_listings(conn):
    save_positions(conn, position("A", "VTI", "2026-11-10T21:00:00+00:00"),
                   position("A", "VXUS", "2026-11-20T21:00:00+00:00"))
    db.set_account_friendly_name(conn, "A", "Roth IRA")
    names = [p["account_friendly_name"] for p in db.list_positions(conn)]
    assert names == ["Roth IRA"]
    names = [p["account_friendly_name"] for p in db.list_positions(conn, start_date=Date(2026, 11, 1))]
    assert names == ["Roth IRA", "Roth IRA"]


def test_friendly_name_survives_position_resave(conn):
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00", price="10.00"))
    db.set_account_friendly_name(conn, "A", "Roth IRA")
    save_positions(conn, position("A", "VTI", "2026-11-20T21:00:00+00:00", price="11.00"),
                   position("A", "VXUS", "2026-11-25T21:00:00+00:00"))
    assert friendly_names(conn) == {"A": "Roth IRA"}


# ---- review status, notes, edited date, manual transactions, categories ----


PRE_REVIEW_SCHEMA = """
CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    source_email_id TEXT NOT NULL UNIQUE,
    original_merchant TEXT NOT NULL,
    original_amount TEXT NOT NULL,
    original_account_name TEXT NOT NULL,
    transaction_timestamp TEXT NOT NULL,
    category TEXT,
    transaction_type TEXT CHECK (transaction_type IN ('Income', 'Expense')),
    deleted_at TEXT,
    merchant TEXT,
    amount TEXT,
    friendly_account_name TEXT
);
CREATE TABLE transaction_tags (
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    PRIMARY KEY (transaction_id, tag)
);
"""


def make_pre_review_db(path, *, orphan_tag=False):
    """A database from before review status: required source email, tags, a deletion, edits."""
    with closing(sqlite3.connect(path)) as old, old:
        old.executescript(PRE_REVIEW_SCHEMA)
        old.executemany(
            "INSERT INTO transactions (id, source_email_id, original_merchant, original_amount,"
            " original_account_name, transaction_timestamp, category, transaction_type,"
            " deleted_at, merchant, amount, friendly_account_name)"
            " VALUES (?, ?, 'M', '1.00', 'Chase 1234', '2026-10-29T22:01:51+00:00', ?, ?, ?, ?,"
            " ?, ?)",
            [(1, "<1@x>", "Gifts", "Expense", None, "Edited", "2.50", "Joint"),
             (5, "<5@x>", None, None, "2026-11-02T00:00:00+00:00", None, None, None)],
        )
        old.executemany("INSERT INTO transaction_tags VALUES (?, ?)",
                        [(1, "a"), (1, "b"), (5, "c")] + ([(99, "orphan")] if orphan_tag else []))


def snapshot_transactions(path):
    with closing(sqlite3.connect(path)) as c:
        return (rows(c, "SELECT * FROM transactions ORDER BY id"),
                rows(c, "SELECT * FROM transaction_tags ORDER BY transaction_id, tag"))


def test_fresh_database_allows_many_transactions_without_source_email(conn):
    for _ in range(2):
        conn.execute("INSERT INTO transactions (original_merchant, original_amount,"
                     " original_account_name, transaction_timestamp) VALUES ('M', '1', 'A', 'T')")
    assert rows(conn, "SELECT count(*) FROM transactions WHERE source_email_id IS NULL") == [(2,)]
    db.save_transaction(conn, tx(), "<a@x>")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO transactions (source_email_id, original_merchant,"
                     " original_amount, original_account_name, transaction_timestamp)"
                     " VALUES ('<a@x>', 'M', '1', 'A', 'T')")


def test_older_database_gets_review_columns(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    with closing(db.connect(path)) as c:
        columns = {r[1] for r in rows(c, "PRAGMA table_info(transactions)")}
        assert {"reviewed_at", "notes", "transaction_date"} <= columns
        items = db.list_transactions(c, deleted=False)
    assert [(i["id"], i["reviewed"], i["notes"], i["transaction_date"], i["manual"])
            for i in items] == [(1, False, None, "2026-10-29", False)]


def test_rebuild_keeps_every_row_tag_and_value(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    with closing(db.connect(path)) as c:
        assert rows(c, "PRAGMA foreign_keys") == [(1,)]
        assert rows(c, "SELECT source_email_id, deleted_at, merchant, amount,"
                       " friendly_account_name, category FROM transactions ORDER BY id") == [
            ("<1@x>", None, "Edited", "2.50", "Joint", "Gifts"),
            ("<5@x>", "2026-11-02T00:00:00+00:00", None, None, None, None)]
        assert rows(c, "SELECT * FROM transaction_tags ORDER BY transaction_id, tag") == [
            (1, "a"), (1, "b"), (5, "c")]
        assert [i["id"] for i in db.list_transactions(c, deleted=True)] == [5]
        notnull = {r[1]: r[3] for r in rows(c, "PRAGMA table_info(transactions)")}
        assert notnull["source_email_id"] == 0
        with c:  # a transaction without a source email can now be stored
            c.execute("INSERT INTO transactions (original_merchant, original_amount,"
                      " original_account_name, transaction_timestamp)"
                      " VALUES ('M', '1', 'A', 'T')")
    # deleting a rebuilt transaction still cascades to its tags
    with closing(db.connect(path)) as c, c:
        c.execute("DELETE FROM transactions WHERE id = 1")
        assert rows(c, "SELECT count(*) FROM transaction_tags WHERE transaction_id = 1") == [(0,)]


def test_rebuild_is_repeatable(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    with closing(db.connect(path)):
        pass
    before = snapshot_transactions(path)
    with closing(db.connect(path)):
        pass
    assert snapshot_transactions(path) == before


def test_failed_rebuild_leaves_old_table_and_tags(tmp_path, monkeypatch):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    before = snapshot_transactions(path)
    monkeypatch.setattr(db, "_TRANSACTION_COLUMNS", (*db._TRANSACTION_COLUMNS, "bogus"))
    raw = sqlite3.connect(path)
    raw.execute("PRAGMA foreign_keys = ON")
    with pytest.raises(sqlite3.OperationalError):
        db._upgrade(raw)
    assert rows(raw, "PRAGMA foreign_keys") == [(1,)]
    assert not raw.in_transaction
    notnull = {r[1]: r[3] for r in rows(raw, "PRAGMA table_info(transactions)")}
    assert notnull["source_email_id"] == 1
    raw.close()
    assert [r[:3] for r in snapshot_transactions(path)[0]] == [r[:3] for r in before[0]]
    assert snapshot_transactions(path)[1] == before[1]


def test_rebuild_that_breaks_a_foreign_key_is_undone(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path, orphan_tag=True)
    with pytest.raises(sqlite3.IntegrityError, match="foreign key"):
        db.connect(path)
    with closing(sqlite3.connect(path)) as c:
        notnull = {r[1]: r[3] for r in rows(c, "PRAGMA table_info(transactions)")}
        assert notnull["source_email_id"] == 1
        assert rows(c, "SELECT count(*) FROM transaction_tags") == [(4,)]


def test_rebuild_skipped_when_another_connection_already_did_it(tmp_path, monkeypatch):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    answers = iter([True, False])
    monkeypatch.setattr(db, "_source_email_required", lambda conn: next(answers))
    raw = sqlite3.connect(path)
    db._allow_missing_source_email(raw)
    assert not raw.in_transaction
    assert rows(raw, "SELECT count(*) FROM transactions") == [(2,)]
    raw.close()


EXPENSE_DEFAULTS = [
    "Groceries", "Dining", "Transport", "Shopping", "Utilities", "Entertainment",
    "Health & Wellness", "Travel", "Mortgage/Rent", "Gas", "Medical", "Miscellaneous",
    "Alcohol & Bars", "Auto", "Streaming"]
INCOME_DEFAULTS = ["Paycheck", "Bonus", "Stock Plan"]


def by_name(conn):
    return {c["name"]: c for c in db.list_categories(conn)}


def test_default_categories_on_new_database(conn):
    found = by_name(conn)
    assert len(db.DEFAULT_CATEGORIES) == 18 == len(found)
    assert sorted(n for n, c in found.items() if c["group"] == "Expenses") == sorted(EXPENSE_DEFAULTS)
    assert sorted(n for n, c in found.items() if c["group"] == "Income") == sorted(INCOME_DEFAULTS)
    assert all(c["color"].startswith("#") and c["transaction_count"] == 0 for c in found.values())
    for old in ("Bills & Utilities", "Health", "Home", "Income", "Transfer"):
        assert old not in found
    names = [c["name"] for c in db.list_categories(conn)]
    assert names == sorted(names, key=str.casefold)


def test_kept_default_colors(conn):
    found = by_name(conn)
    assert found["Utilities"]["color"] == "#7a6a4f"
    assert found["Health & Wellness"]["color"] == "#2f9e9a"
    assert found["Mortgage/Rent"]["color"] == "#b5832d"


def make_pre_group_db(path):
    """A database from before categories had groups: old defaults, a custom one, no groups."""
    make_pre_review_db(path)
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.execute("CREATE TABLE categories (name TEXT PRIMARY KEY COLLATE NOCASE, color TEXT)")
        raw.executemany("INSERT INTO categories VALUES (?, ?)", [
            ("Dining", "#111111"), ("Bills & Utilities", "#7a6a4f"), ("Home", "#b5832d"),
            ("Health", "#2f9e9a"), ("Income", "#2f6b2f"), ("Bonus", None)])
        raw.executemany(
            "INSERT INTO transactions (id, source_email_id, original_merchant, original_amount,"
            " original_account_name, transaction_timestamp)"
            " VALUES (?, ?, 'M', '1.00', 'Chase 1234', '2026-10-29T22:01:51+00:00')",
            [(2, "<2@x>"), (3, "<3@x>"), (4, "<4@x>")])


def test_database_without_groups_is_upgraded(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    with closing(db.connect(path)) as c:
        found = by_name(c)
    assert found["Dining"]["group"] == "Expenses"
    assert found["Dining"]["color"] == "#111111"  # a present category is not changed
    for name in ("Utilities", "Mortgage/Rent", "Health & Wellness", "Gas", "Streaming"):
        assert found[name]["group"] == "Expenses"
    for name in ("Paycheck", "Stock Plan"):
        assert found[name]["group"] == "Income"
    assert found["Bonus"]["group"] == "Expenses" and found["Bonus"]["color"] is None
    assert sum(n == "Bonus" for n in found) == 1


def set_categories(path, assignments):
    """Put the pre-review database's transactions (by id) in the given categories."""
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.executemany("UPDATE transactions SET category = ? WHERE id = ?",
                        [(c, i) for i, c in assignments])


def stored_categories(path):
    with closing(sqlite3.connect(path)) as raw:
        return dict(raw.execute("SELECT id, category FROM transactions"))


def test_original_defaults_are_migrated(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    set_categories(path, [(1, "Bills & Utilities"), (2, "Home"), (3, "Health"), (4, "Income"),
                          (5, "Dining")])
    with closing(db.connect(path)) as c:
        found = by_name(c)
    # Renamed, keeping the color the old row had.
    for gone in ("Bills & Utilities", "Home", "Health", "Income", "Transfer"):
        assert gone not in found
    assert found["Utilities"]["color"] == "#7a6a4f" and found["Utilities"]["transaction_count"] == 1
    assert found["Mortgage/Rent"]["transaction_count"] == 1
    assert found["Health & Wellness"]["transaction_count"] == 1
    assert found["Dining"]["transaction_count"] == 0  # its only transaction (5) is deleted
    assert len(found) == 18
    stored = stored_categories(path)
    assert [stored[i] for i in (1, 2, 3, 4, 5)] == [
        "Utilities", "Mortgage/Rent", "Health & Wellness", None, "Dining"]


def test_migration_keeps_a_customized_color(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.execute("UPDATE categories SET color = '#abcdef' WHERE name = 'Home'")
    with closing(db.connect(path)) as c:
        assert by_name(c)["Mortgage/Rent"]["color"] == "#abcdef"


def test_migration_merges_into_a_category_that_already_exists(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.execute("INSERT INTO categories VALUES ('Mortgage/Rent', '#999999')")
    set_categories(path, [(1, "Home"), (2, "Home"), (3, "Mortgage/Rent")])
    with closing(db.connect(path)) as c:
        found = by_name(c)
    assert "Home" not in found
    assert found["Mortgage/Rent"]["transaction_count"] == 3
    assert found["Mortgage/Rent"]["color"] == "#999999"
    assert [n for n in found if n.casefold() == "mortgage/rent"] == ["Mortgage/Rent"]


def test_migration_matches_names_ignoring_case_and_moves_deleted_transactions(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.execute("UPDATE categories SET name = 'health' WHERE name = 'Health'")
        raw.execute("UPDATE transactions SET deleted_at = '2026-11-01T00:00:00+00:00' WHERE id = 1")
    set_categories(path, [(1, "HEALTH"), (2, "health"), (3, "tRaNsFeR")])
    with closing(db.connect(path)) as c:
        found = by_name(c)
        assert "health" not in found and "Health" not in found
        assert found["Health & Wellness"]["transaction_count"] == 1  # id 1 is deleted
    stored = stored_categories(path)
    assert [stored[i] for i in (1, 2, 3)] == ["Health & Wellness", "Health & Wellness", None]


def test_migration_changes_nothing_else_about_transactions(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    set_categories(path, [(1, "Income")])
    with closing(sqlite3.connect(path)) as raw:
        before = raw.execute(
            "SELECT id, original_merchant, merchant, amount, friendly_account_name, deleted_at"
            " FROM transactions ORDER BY id").fetchall()
    with closing(db.connect(path)):
        pass
    with closing(sqlite3.connect(path)) as raw:
        assert raw.execute(
            "SELECT id, original_merchant, merchant, amount, friendly_account_name, deleted_at"
            " FROM transactions ORDER BY id").fetchall() == before


def test_migration_runs_once(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c, c:
        db.create_category(c, "Home", None, "Expenses")
        db.create_category(c, "Income", None, "Expenses")
        db.save_transaction(c, tx(), "<a@x>")
        db.update_transaction(c, 1, {"category": "Home"})
    with closing(db.connect(path)) as c:
        found = by_name(c)
        assert found["Home"]["transaction_count"] == 1 and "Income" in found


def test_migration_on_a_new_database_only_records_itself(conn):
    assert rows(conn, "SELECT id FROM category_migrations") == [("original-defaults",)]
    assert len(db.list_categories(conn)) == 18


def test_failed_migration_changes_and_records_nothing(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    set_categories(path, [(1, "Home"), (2, "Income")])
    with closing(sqlite3.connect(path)) as setup, setup:
        setup.execute("CREATE TRIGGER boom BEFORE DELETE ON categories "
                      "WHEN OLD.name = 'Income' BEGIN SELECT RAISE(ABORT, 'boom'); END")
    with pytest.raises(sqlite3.Error):
        db.connect(path)
    with closing(sqlite3.connect(path)) as check:
        assert dict(check.execute("SELECT id, category FROM transactions WHERE id IN (1, 2)")) == {
            1: "Home", 2: "Income"}
        names = {r[0] for r in check.execute("SELECT name FROM categories")}
        assert {"Home", "Income"} <= names and "Mortgage/Rent" not in names
        assert check.execute("SELECT count(*) FROM category_migrations").fetchone() == (0,)
    with closing(sqlite3.connect(path)) as setup, setup:
        setup.execute("DROP TRIGGER boom")
    with closing(db.connect(path)) as c:
        assert stored_categories(path)[1] == "Mortgage/Rent"
        assert "Home" not in by_name(c)


def test_used_categories_are_added_on_open(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.executemany("UPDATE transactions SET category = ? WHERE id = ?",
                        [("Pets", 1), ("pets", 5)])
    with closing(db.connect(path)) as c:
        found = [i for i in db.list_categories(c) if i["name"].casefold() == "pets"]
        assert found == [{"name": "Pets", "color": None, "group": "Expenses",
                          "transaction_count": 1}]


def test_customized_default_survives_reopen(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c, c:
        c.execute("UPDATE categories SET color = '#000000' WHERE name = 'Dining'")
    with closing(db.connect(path)) as c:
        dining = by_name(c)["Dining"]
        assert dining["color"] == "#000000" and dining["group"] == "Expenses"


def test_deleted_and_renamed_defaults_do_not_come_back(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c, c:
        db.delete_category(c, "Streaming")
        db.update_category(c, "Dining", {"name": "Eating Out"})
    for _ in range(2):
        with closing(db.connect(path)) as c:
            found = by_name(c)
            assert "Streaming" not in found and "Dining" not in found
            assert "Eating Out" in found and len(found) == 17


def test_default_is_not_added_over_an_existing_name(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_group_db(path)
    with closing(db.connect(path)) as c:
        assert [n for n in by_name(c) if n.casefold() == "bonus"] == ["Bonus"]
        assert by_name(c)["Bonus"]["group"] == "Expenses"


def test_category_names_unique_ignoring_case(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO categories (name) VALUES ('travel')")


def test_category_group_must_be_income_or_expenses(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO categories (name, category_group) VALUES ('X', 'Other')")


def test_create_category(conn):
    assert db.create_category(conn, "Pets", "#a35fb5", "Expenses") == {
        "name": "Pets", "color": "#a35fb5", "group": "Expenses", "transaction_count": 0}
    assert db.create_category(conn, "Interest", None, "Income")["group"] == "Income"
    names = [c["name"] for c in db.list_categories(conn)]
    assert names == sorted(names, key=str.casefold)
    assert "Pets" in names
    with pytest.raises(ValueError):
        db.create_category(conn, "X", None, "Other")


@pytest.mark.parametrize("name", ["travel", "TRAVEL", "Travel"])
def test_create_category_rejects_duplicates_ignoring_case(conn, name):
    with pytest.raises(db.DuplicateCategoryError):
        db.create_category(conn, name, None, "Expenses")


def test_create_category_rejects_a_name_used_in_the_other_group(conn):
    with pytest.raises(db.DuplicateCategoryError):
        db.create_category(conn, "bonus", None, "Expenses")


def test_create_category_rejects_non_ascii_duplicates(conn):
    db.create_category(conn, "Café", None, "Expenses")
    with pytest.raises(db.DuplicateCategoryError):
        db.create_category(conn, "CAFÉ", None, "Expenses")


def test_resolve_category_uses_list_spelling(conn):
    assert db.resolve_category(conn, "utilities") == "Utilities"
    with pytest.raises(db.UnknownCategoryError):
        db.resolve_category(conn, "Hobbies")


def put_in_category(conn, category, n=3, deleted=1):
    """Store ``n`` transactions in ``category`` and soft-delete ``deleted`` of them."""
    ids = []
    for i in range(n):
        db.save_transaction(conn, tx(merchant=f"M{category}{i}"), f"<{category}{i}@x>")
        tid = conn.execute("SELECT max(id) FROM transactions").fetchone()[0]
        db.update_transaction(conn, tid, {"category": category})
        ids.append(tid)
    db.soft_delete_transactions(conn, ids[:deleted])
    return ids


def categories_of(conn, ids):
    return [conn.execute("SELECT category FROM transactions WHERE id = ?", (i,)).fetchone()[0]
            for i in ids]


def test_transaction_count_counts_active_transactions_only(conn):
    put_in_category(conn, "Dining", n=4, deleted=1)
    assert by_name(conn)["Dining"]["transaction_count"] == 3


def test_update_category_color_only(conn):
    ids = put_in_category(conn, "Dining")
    item = db.update_category(conn, "dining", {"color": "#112233"})
    assert item == {"name": "Dining", "color": "#112233", "group": "Expenses",
                    "transaction_count": 2}
    assert categories_of(conn, ids) == ["Dining"] * 3
    assert db.update_category(conn, "Dining", {"color": None})["color"] is None


def test_rename_category_renames_its_transactions_deleted_ones_too(conn):
    ids = put_in_category(conn, "Dining")
    other = put_in_category(conn, "Travel", n=1, deleted=0)
    item = db.update_category(conn, "Dining", {"name": "Eating Out"})
    assert item["name"] == "Eating Out" and item["transaction_count"] == 2
    assert categories_of(conn, ids) == ["Eating Out"] * 3
    assert categories_of(conn, other) == ["Travel"]
    assert "Dining" not in by_name(conn)


def test_rename_keeps_review_state_and_group(conn):
    [tid] = put_in_category(conn, "Gas", n=1, deleted=0)
    db.update_transaction(conn, tid, {"notes": "n"})
    before = rows(conn, f"SELECT reviewed_at, notes FROM transactions WHERE id = {tid}")
    assert db.update_category(conn, "Gas", {"name": "Fuel"})["group"] == "Expenses"
    assert rows(conn, f"SELECT reviewed_at, notes FROM transactions WHERE id = {tid}") == before


def test_rename_can_change_only_the_case(conn):
    ids = put_in_category(conn, "Travel", n=1, deleted=0)
    assert db.update_category(conn, "Travel", {"name": "TRAVEL"})["name"] == "TRAVEL"
    assert categories_of(conn, ids) == ["TRAVEL"]


def test_rename_to_another_category_is_rejected(conn):
    ids = put_in_category(conn, "Dining")
    with pytest.raises(db.DuplicateCategoryError):
        db.update_category(conn, "Dining", {"name": "travel"})
    with pytest.raises(db.DuplicateCategoryError):
        db.update_category(conn, "Dining", {"name": "Bonus"})  # in the other group
    assert categories_of(conn, ids) == ["Dining"] * 3


def test_update_and_delete_unknown_category(conn):
    with pytest.raises(db.UnknownCategoryError):
        db.update_category(conn, "Nothing", {"color": "#112233"})
    with pytest.raises(db.UnknownCategoryError):
        db.delete_category(conn, "Nothing")


def test_delete_category_uncategorizes_its_transactions(conn):
    ids = put_in_category(conn, "Streaming", n=3, deleted=1)
    other = put_in_category(conn, "Gas", n=1, deleted=0)
    db.delete_category(conn, "streaming")
    assert "Streaming" not in by_name(conn)
    assert categories_of(conn, ids) == [None] * 3
    assert categories_of(conn, other) == ["Gas"]


def break_transaction_updates(conn):
    conn.commit()  # keep the setup, so the failed change is all that rolls back
    conn.execute("CREATE TRIGGER boom BEFORE UPDATE ON transactions "
                 "BEGIN SELECT RAISE(ABORT, 'boom'); END")


def test_failed_rename_changes_nothing(conn):
    ids = put_in_category(conn, "Dining")
    break_transaction_updates(conn)
    with pytest.raises(sqlite3.Error), conn:
        db.update_category(conn, "Dining", {"name": "Eating Out", "color": "#112233"})
    assert "Dining" in by_name(conn) and "Eating Out" not in by_name(conn)
    assert by_name(conn)["Dining"]["color"] != "#112233"
    assert categories_of(conn, ids) == ["Dining"] * 3


def test_failed_delete_changes_nothing(conn):
    ids = put_in_category(conn, "Dining")
    break_transaction_updates(conn)
    with pytest.raises(sqlite3.Error), conn:
        db.delete_category(conn, "Dining")
    assert "Dining" in by_name(conn)
    assert categories_of(conn, ids) == ["Dining"] * 3


def test_new_transaction_needs_review_with_no_notes_or_date(conn):
    seed(conn, 1)
    [item] = db.list_transactions(conn, deleted=False)
    assert (item["reviewed"], item["notes"], item["manual"]) == (False, None, False)
    assert item["transaction_date"] == "2026-10-29"
    assert rows(conn, "SELECT reviewed_at, notes, transaction_date FROM transactions") == [
        (None, None, None)]


def test_update_reviewed_notes_and_date(conn):
    seed(conn, 1)
    item = updated(conn, 1, {"reviewed": True, "notes": "Dinner",
                                           "transaction_date": "2026-10-28"})
    assert (item["reviewed"], item["notes"], item["transaction_date"]) == (
        True, "Dinner", "2026-10-28")
    assert item["transaction_timestamp"] == "2026-10-29T22:01:51+00:00"
    [(stamp,)] = rows(conn, "SELECT reviewed_at FROM transactions")
    assert stamp.endswith("+00:00")
    item = updated(conn, 1, {"reviewed": False, "notes": None,
                                           "transaction_date": None})
    assert (item["reviewed"], item["notes"], item["transaction_date"]) == (
        False, None, "2026-10-29")
    assert rows(conn, "SELECT reviewed_at FROM transactions") == [(None,)]


def test_update_category_uses_list_spelling_and_clears(conn):
    seed(conn, 1)
    assert updated(conn, 1, {"category": "travel"})["category"] == "Travel"
    assert updated(conn, 1, {"category": None})["category"] is None


def test_update_with_unknown_category_changes_nothing(conn):
    seed(conn, 1)
    db.update_transaction(conn, 1, {"tags": ["a"]})
    with pytest.raises(db.UnknownCategoryError):
        db.update_transaction(conn, 1, {"category": "Hobbies", "merchant": "X", "tags": ["z"],
                                        "reviewed": True})
    [item] = db.list_transactions(conn, deleted=False)
    assert (item["category"], item["merchant"], item["tags"], item["reviewed"]) == (
        None, "M0", ["a"], False)


def test_date_filters_use_edited_date(conn):
    db.save_transaction(conn, tx(timestamp="2026-11-01T02:00:00+00:00"), "<a@x>")
    db.save_transaction(conn, tx(timestamp="2026-11-05T02:00:00+00:00"), "<b@x>")
    db.update_transaction(conn, 1, {"transaction_date": "2026-10-31"})
    assert ids(conn, end_date=Date(2026, 10, 31)) == [1]
    assert ids(conn, start_date=Date(2026, 11, 1)) == [2]
    db.update_transaction(conn, 1, {"transaction_date": None})
    assert ids(conn, end_date=Date(2026, 10, 31)) == []


def test_create_transaction(conn):
    item = db.create_transaction(
        conn, merchant="Corner Bakery", amount="12.50", transaction_type="Expense",
        transaction_date="2026-12-19", account="Chase Sapphire", category="dining",
        tags=["lunch", "lunch", "team"], notes="With Sam")
    assert item == {
        "id": 1, "original_merchant": "Corner Bakery", "original_amount": "12.50",
        "merchant": "Corner Bakery", "amount": "12.50",
        "original_account_name": "Chase Sapphire", "friendly_account_name": None,
        "transaction_timestamp": "2026-12-19T00:00:00+00:00", "transaction_date": "2026-12-19",
        "category": "Dining", "transaction_type": "Expense", "notes": "With Sam",
        "reviewed": False, "manual": True, "deleted_at": None, "split_group_id": None,
            "recurrence": None, "recurring_transaction_id": None, "tags": ["lunch", "team"],
            "pinned_fields": ["category", "notes", "tags"], "applied_rules": []}
    assert rows(conn, "SELECT source_email_id FROM transactions") == [(None,)]


def test_create_transaction_defaults_and_coexistence(conn):
    kwargs = {"merchant": "M", "amount": "1", "transaction_type": "Income",
              "transaction_date": "2026-12-01", "account": "A"}
    first = db.create_transaction(conn, **kwargs)
    second = db.create_transaction(conn, **kwargs)
    assert (first["category"], first["notes"], first["tags"]) == (None, None, [])
    assert [first["id"], second["id"]] == [1, 2]


def test_create_transaction_with_unknown_category_adds_nothing(conn):
    with pytest.raises(db.UnknownCategoryError):
        db.create_transaction(conn, merchant="M", amount="1", transaction_type="Income",
                              transaction_date="2026-12-01", account="A", category="Hobbies")
    assert rows(conn, "SELECT count(*) FROM transactions") == [(0,)]


def test_manual_transaction_survives_refresh(conn):
    manual = db.create_transaction(conn, merchant="M", amount="1", transaction_type="Income",
                                   transaction_date="2026-12-01", account="A")
    seed(conn, 2)
    assert db.list_transactions(conn, deleted=False)[0] == manual


def test_resaving_same_email_keeps_review_notes_and_date(conn):
    seed(conn, 1)
    edited = db.update_transaction(conn, 1, {"reviewed": True, "notes": "n",
                                             "transaction_date": "2026-10-01"})
    db.save_transaction(conn, tx(merchant="Reimported"), "<0@x>")
    assert db.list_transactions(conn, deleted=False) == [edited]


def test_restore_transactions(conn):
    seed(conn, 3)
    db.update_transaction(conn, 1, {"tags": ["a"], "notes": "n", "reviewed": True})
    before = db.list_transactions(conn, deleted=False)[0]
    db.soft_delete_transactions(conn, [1, 2])
    assert db.restore_transactions(conn, [1, 1, 3, 99]) == [1]
    assert db.list_transactions(conn, deleted=False)[0] == before
    assert ids(conn) == [1, 3]
    assert db.restore_transactions(conn, [2, 2]) == [2]
    assert db.restore_transactions(conn, []) == []
    assert db.restore_transactions(conn, [2]) == []


# ---- splitting a transaction ----

def part(amount, merchant="Whole Foods", **overrides):
    return {"merchant": merchant, "amount": amount, "transaction_type": "Expense",
            "transaction_date": "2026-12-18", **overrides}


def split_ok(conn, transaction_id, parts):
    """Split a transaction that must exist and return its parts."""
    items = db.split_transaction(conn, transaction_id, parts)
    assert items is not None
    return items


def saved_parsed(conn, amount="-184.32"):
    with conn:
        db.save_transaction(conn, tx("WHOLEFDS MKT", amount), "<1@x>")
    return db.list_transactions(conn, deleted=False)[0]["id"]


def test_older_database_gets_split_group_column(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_review_db(path)
    with closing(db.connect(path)) as c:
        assert "split_group_id" in {r[1] for r in rows(c, "PRAGMA table_info(transactions)")}
        assert [i["split_group_id"] for i in db.list_transactions(c, deleted=False)] == [None]
    with closing(db.connect(path)) as c:  # reopening changes nothing
        assert [i["id"] for i in db.list_transactions(c, deleted=False)] == [1]


def test_split_updates_the_first_part_and_creates_the_rest(conn):
    original = saved_parsed(conn)
    with conn:
        items = split_ok(conn, original, [
            part("-120.00", category="groceries", tags=["a"], notes="n"),
            part("-64.32", merchant="Liquor", category="Alcohol & Bars", tags=["party"])])
    assert items is not None
    first, second = items
    assert first["id"] == original and first["merchant"] == "Whole Foods"
    assert (first["original_merchant"], first["original_amount"], first["manual"]) == (
        "WHOLEFDS MKT", "-184.32", False)
    assert (first["amount"], first["category"], first["tags"], first["notes"]) == (
        "-120.00", "Groceries", ["a"], "n")
    assert second["id"] != original
    assert (second["merchant"], second["original_merchant"], second["amount"],
            second["original_amount"], second["category"], second["tags"]) == (
        "Liquor", "Liquor", "-64.32", "-64.32", "Alcohol & Bars", ["party"])
    assert (second["original_account_name"], second["reviewed"], second["manual"],
            second["transaction_date"]) == ("Chase 1234", False, True, "2026-12-18")
    assert first["split_group_id"] and first["split_group_id"] == second["split_group_id"]
    assert rows(conn, "SELECT source_email_id FROM transactions ORDER BY id") == [
        ("<1@x>",), (None,)]


def test_split_keeps_the_review_status_of_the_first_part(conn):
    original = saved_parsed(conn)
    with conn:
        db.update_transaction(conn, original, {"reviewed": True})
        first, second = split_ok(conn, original, [part("-100.00"), part("-84.32")])
    assert (first["reviewed"], second["reviewed"]) == (True, False)


def test_split_into_three_parts_in_order(conn):
    original = saved_parsed(conn, "-90.00")
    with conn:
        items = split_ok(conn, original, [
            part("-30.00", merchant="A"), part("-30.00", merchant="B"), part("-30.00", merchant="C")])
    assert [i["merchant"] for i in items] == ["A", "B", "C"]
    assert len({i["split_group_id"] for i in items}) == 1


def test_split_amounts_must_add_up_to_the_edited_amount(conn):
    original = saved_parsed(conn)
    with conn:
        db.update_transaction(conn, original, {"amount": "-100.00"})
    with pytest.raises(db.SplitAmountError), conn:
        db.split_transaction(conn, original, [part("-60.00"), part("-39.99")])
    with conn:
        assert db.split_transaction(conn, original, [part("-60.00"), part("-40.00")])


def test_split_with_unknown_category_changes_nothing(conn):
    original = saved_parsed(conn)
    with pytest.raises(db.UnknownCategoryError), conn:
        db.split_transaction(conn, original, [part("-100.00"), part("-84.32", category="Nope")])
    assert [i["merchant"] for i in db.list_transactions(conn, deleted=False)] == ["WHOLEFDS MKT"]


def test_split_missing_or_deleted_transaction_is_none(conn):
    original = saved_parsed(conn)
    assert db.split_transaction(conn, 99, [part("-1.00"), part("-183.32")]) is None
    with conn:
        db.soft_delete_transactions(conn, [original])
    assert db.split_transaction(conn, original, [part("-100.00"), part("-84.32")]) is None


def test_split_failure_midway_rolls_everything_back(conn, monkeypatch):
    original = saved_parsed(conn)

    def boom(*args):
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(db, "_replace_tags", boom)
    with pytest.raises(sqlite3.OperationalError), conn:
        db.split_transaction(conn, original, [part("-100.00"), part("-84.32")])
    [item] = db.list_transactions(conn, deleted=False)
    assert (item["merchant"], item["amount"], item["split_group_id"]) == (
        "WHOLEFDS MKT", "-184.32", None)


def test_split_group_shows_only_while_two_parts_are_active(conn):
    original = saved_parsed(conn)
    with conn:
        first, second = split_ok(conn, original, [part("-100.00"), part("-84.32")])
        db.soft_delete_transactions(conn, [second["id"]])
    [only] = db.list_transactions(conn, deleted=False)
    assert only["split_group_id"] is None
    with conn:
        db.restore_transactions(conn, [second["id"]])
    assert {i["split_group_id"] for i in db.list_transactions(conn, deleted=False)} == {
        first["split_group_id"]}


def test_tables_without_an_owner_column_get_one(tmp_path):
    path = str(tmp_path / "old.db")
    tables = ("investment_positions", "investment_accounts", "categories", "rules")
    with closing(db.connect(path)) as conn:
        for table in ("transactions", *tables):
            conn.execute(f"DROP TRIGGER {table}_owner")
        for table in tables:
            conn.execute(f"ALTER TABLE {table} DROP COLUMN user_id")
        before = conn.execute("SELECT name, color FROM categories ORDER BY name").fetchall()
    with closing(db.connect(path)) as conn:
        assert conn.execute("SELECT name, color FROM categories ORDER BY name").fetchall() == before
        for table in tables:
            assert "user_id" in {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        assert db.get_user(conn) is None


def test_only_one_user(conn):
    fields = {"first_name": "Alex", "imap_user": "a@b.c", "imap_password": "token",
              "pending_folder": "p", "processed_folder": "d", "failed_folder": "f"}
    created = db.create_user(conn, fields)
    with pytest.raises(db.UserExistsError):
        db.create_user(conn, fields)
    db.update_user(conn, {})
    assert db.get_user(conn) == created
    assert "token" not in repr(created)


def test_user_id_is_a_foreign_key(conn):
    tables = ("transactions", "investment_positions", "investment_accounts", "categories", "rules")
    for table in tables:
        keys = {(row[2], row[3], row[4]) for row in conn.execute(f"PRAGMA foreign_key_list({table})")}
        assert ("users", "user_id", "user_id") in keys, table
    db.save_transaction(conn, tx(), "<fk@x>")
    for table in ("transactions", "categories"):
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
            conn.execute(f"UPDATE {table} SET user_id = 'nobody'")
