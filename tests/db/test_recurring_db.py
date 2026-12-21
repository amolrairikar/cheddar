"""Recurrence rules, recurring membership and the month query in the database layer."""

import sqlite3
from contextlib import closing
from datetime import date as Date
from decimal import Decimal

import db
import pytest
from email_parser.parsing.models import Transaction


@pytest.fixture
def conn(tmp_path):
    with closing(db.connect(str(tmp_path / "t.db"))) as c:
        yield c


def make(conn, merchant="Netflix", amount="15.49", day="2026-11-05", kind="Expense", **kwargs):
    return db.create_transaction(
        conn, merchant=merchant, amount=amount, transaction_type=kind,
        transaction_date=day, account="Amex Gold", **kwargs)["id"]


def rule(frequency="monthly", **kwargs):
    base = dict.fromkeys(db._RULE_COLUMNS)
    return {**base, "frequency": frequency, "end_type": "never", **kwargs}


def updated(conn, transaction_id, changes):
    got = db.update_transaction(conn, transaction_id, changes)
    assert got is not None
    return got


def split(conn, transaction_id, parts):
    got = db.split_transaction(conn, transaction_id, parts)
    assert got is not None
    return [t["id"] for t in got]


def item(conn, transaction_id):
    [found] = [t for t in db.list_transactions(conn, False) if t["id"] == transaction_id]
    return found


def member_ids(conn, holder):
    return [t["id"] for t in db.list_transactions(conn, False) if t["recurring_transaction_id"] == holder]


def netflix_history(conn):
    return [make(conn, day=f"2026-{m:02d}-05") for m in (9, 10, 11)]


# ---- storage ----

def test_upgrade_adds_recurrence_tables(tmp_path):
    path = str(tmp_path / "old.db")
    with closing(sqlite3.connect(path)) as c, c:
        c.executescript(
            "CREATE TABLE transactions (id INTEGER PRIMARY KEY, source_email_id TEXT UNIQUE NOT NULL,"
            " original_merchant TEXT NOT NULL, original_amount TEXT NOT NULL,"
            " original_account_name TEXT NOT NULL, transaction_timestamp TEXT NOT NULL,"
            " category TEXT, transaction_type TEXT);"
            "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
            " original_account_name, transaction_timestamp) VALUES ('a', 'Netflix', '-15.49', 'X',"
            " '2026-11-05T00:00:00+00:00');")
    with closing(db.connect(path)) as c:
        names = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        [t] = db.list_transactions(c, False)
    assert {"transaction_recurrence", "transaction_recurrence_members"} <= names
    assert (t["merchant"], t["recurrence"], t["recurring_transaction_id"]) == ("Netflix", None, None)


def test_new_transactions_have_no_rule(conn):
    t = item(conn, make(conn))
    assert (t["recurrence"], t["recurring_transaction_id"]) == (None, None)


def test_set_rule_is_stored_with_anchor_and_replaces(conn):
    tid = make(conn, day="2026-12-14")
    assert db.set_recurrence(conn, tid, rule("weekly", amount="15.49"))
    assert item(conn, tid)["recurrence"] == {
        "frequency": "weekly", "interval": None, "nth_weekday": None,
        "end": {"type": "never"}, "amount": "15.49", "anchor_date": "2026-12-14"}
    db.set_recurrence(conn, tid, rule("custom", interval_every=3, interval_unit="weeks",
                                      end_type="after_count", end_count=5))
    got = item(conn, tid)["recurrence"]
    assert got["interval"] == {"every": 3, "unit": "weeks"}
    assert got["end"] == {"type": "after_count", "count": 5} and got["amount"] is None
    assert conn.execute("SELECT count(*) FROM transaction_recurrence").fetchone() == (1,)


def test_rule_forms_round_trip(conn):
    tid = make(conn)
    db.set_recurrence(conn, tid, rule("custom", nth=4, weekday=3, end_type="on_date",
                                      end_date="2027-01-31"))
    got = item(conn, tid)["recurrence"]
    assert got["nth_weekday"] == {"nth": 4, "weekday": "thursday"}
    assert got["end"] == {"type": "on_date", "date": "2027-01-31"}


def test_rule_persists_across_reopen(tmp_path):
    path = str(tmp_path / "t.db")
    with closing(db.connect(path)) as c, c:
        tid = make(c)
        db.set_recurrence(c, tid, rule())
    with closing(db.connect(path)) as c:
        assert item(c, tid)["recurrence"]["frequency"] == "monthly"
        assert item(c, tid)["recurring_transaction_id"] == tid


def test_set_rule_on_missing_or_deleted_transaction(conn):
    assert not db.set_recurrence(conn, 99, rule())
    tid = make(conn)
    db.soft_delete_transactions(conn, [tid])
    assert not db.set_recurrence(conn, tid, rule())


def test_anchor_and_criteria_fixed_when_set(conn):
    tid = make(conn, day="2026-12-14")
    db.set_recurrence(conn, tid, rule())
    db.update_transaction(conn, tid, {"transaction_date": "2026-12-20", "merchant": "Netflix Inc"})
    assert item(conn, tid)["recurrence"]["anchor_date"] == "2026-12-14"
    row = conn.execute("SELECT merchant, direction FROM transaction_recurrence").fetchone()
    assert row == ("Netflix", "Expense")
    assert item(conn, tid)["recurring_transaction_id"] == tid  # the holder stays a member


def test_bad_rule_changes_nothing(conn):
    tid = make(conn)
    conn.commit()
    with pytest.raises(sqlite3.IntegrityError), conn:
        db.set_recurrence(conn, tid, rule("fortnightly"))
    assert item(conn, tid)["recurrence"] is None
    assert conn.execute("SELECT count(*) FROM transaction_recurrence_members").fetchone() == (0,)


def test_failure_part_way_rolls_back_rule_and_membership(conn, monkeypatch):
    ids = netflix_history(conn)
    conn.commit()

    def boom(*_):
        raise sqlite3.OperationalError("disk")

    monkeypatch.setattr(db, "_relink", boom)
    with pytest.raises(sqlite3.OperationalError), conn:
        db.set_recurrence(conn, ids[-1], rule())
    monkeypatch.undo()
    assert item(conn, ids[-1])["recurrence"] is None
    assert member_ids(conn, ids[-1]) == []


def test_soft_delete_and_restore_keep_the_rule(conn):
    ids = netflix_history(conn)
    db.set_recurrence(conn, ids[-1], rule())
    db.soft_delete_transactions(conn, [ids[-1]])
    assert db.list_recurring(conn, Date(2026, 11, 1), Date(2026, 11, 20))["occurrences"] == []
    assert [t["recurring_transaction_id"] for t in db.list_transactions(conn, False)] == [None, None]
    db.restore_transactions(conn, [ids[-1]])
    assert item(conn, ids[-1])["recurrence"]["anchor_date"] == "2026-11-05"
    assert member_ids(conn, ids[-1]) == ids


def test_clear_rule_frees_members_and_forgets_unlinks(conn):
    a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    db.unlink_recurring(conn, a)
    db.clear_recurrence(conn, c)
    db.clear_recurrence(conn, c)  # nothing left to clear
    assert member_ids(conn, c) == [] and item(conn, c)["recurrence"] is None
    assert conn.execute("SELECT count(*) FROM transaction_recurrence_members").fetchone() == (0,)
    db.set_recurrence(conn, c, rule())
    assert member_ids(conn, c) == [a, b, c]


# ---- membership ----

def test_history_is_linked_when_a_rule_is_set(conn):
    a, b, c = netflix_history(conn)
    other = make(conn, merchant="Hulu")
    db.set_recurrence(conn, c, rule())
    assert member_ids(conn, c) == [a, b, c]
    assert item(conn, other)["recurring_transaction_id"] is None
    assert item(conn, a)["recurrence"] is None


def test_merchant_ignores_case_and_direction_must_match(conn):
    c = make(conn)
    shout = make(conn, merchant="NETFLIX", day="2026-10-05")
    refund = make(conn, kind="Income", day="2026-10-06")
    db.set_recurrence(conn, c, rule())
    assert member_ids(conn, c) == sorted([shout, c])
    assert item(conn, refund)["recurring_transaction_id"] is None


def test_direction_falls_back_to_the_sign_of_the_amount(conn):
    parsed = [Transaction("Spotify", Decimal(a), "Amex", f"2026-{m}-05T00:00:00+00:00")
              for a, m in (("-10.99", "10"), ("-10.99", "11"), ("10.99", "09"))]
    for i, t in enumerate(parsed):
        db.save_transaction(conn, t, f"<{i}@x>")
    db.set_recurrence(conn, 2, rule())
    assert member_ids(conn, 2) == [1, 2]


def test_amount_separates_two_recurring_transactions(conn):
    icloud = [make(conn, merchant="Apple", amount="9.99", day=f"2026-{m}-03") for m in (10, 11)]
    care = [make(conn, merchant="Apple", amount="6.99", day=f"2026-{m}-03") for m in (10, 11)]
    db.set_recurrence(conn, icloud[-1], rule(amount="9.99"))
    db.set_recurrence(conn, care[-1], rule(amount="6.99"))
    assert member_ids(conn, icloud[-1]) == icloud
    assert member_ids(conn, care[-1]) == care


def test_no_amount_means_any_amount(conn):
    ids = [make(conn, merchant="Power Co", amount=a, day=f"2026-{m}-10")
           for a, m in (("61.20", 9), ("58.75", 10), ("70.10", 11))]
    db.set_recurrence(conn, ids[-1], rule())
    assert member_ids(conn, ids[-1]) == ids


def test_rule_with_an_amount_wins_then_lowest_id(conn):
    any_amount = make(conn, merchant="Apple", amount="4.00", day="2026-10-03")
    exact = make(conn, merchant="Apple", amount="9.99", day="2026-11-03")
    db.set_recurrence(conn, any_amount, rule())
    db.set_recurrence(conn, exact, rule(amount="9.99"))
    assert item(conn, exact)["recurring_transaction_id"] == exact
    assert item(conn, any_amount)["recurring_transaction_id"] == any_amount
    nine = make(conn, merchant="Apple", amount="9.99", day="2026-12-03")
    four = make(conn, merchant="Apple", amount="4.00", day="2026-12-04")
    assert item(conn, nine)["recurring_transaction_id"] == exact
    assert item(conn, four)["recurring_transaction_id"] == any_amount
    other = make(conn, merchant="Apple", amount="7.00", day="2026-12-05")
    third = make(conn, merchant="Apple", amount="7.00", day="2026-12-06")
    db.set_recurrence(conn, third, rule())  # higher id than any_amount: any_amount keeps winning
    assert item(conn, other)["recurring_transaction_id"] == any_amount


def test_new_transactions_join_on_every_write_path(conn):
    c = make(conn)
    db.set_recurrence(conn, c, rule())
    created = make(conn, day="2026-12-05")
    db.save_transaction(conn, Transaction("Netflix", Decimal("-15.49"), "Amex", "2026-12-06T00:00:00+00:00"), "<x@x>")
    db.save_transaction(conn, Transaction("Netflix", Decimal("-15.49"), "Amex", "2026-12-06T00:00:00+00:00"), "<x@x>")
    parsed = max(t["id"] for t in db.list_transactions(conn, False))
    assert member_ids(conn, c) == [c, created, parsed]


def test_edit_makes_a_transaction_join_and_leave(conn):
    c = make(conn)
    db.set_recurrence(conn, c, rule(amount="15.49"))
    stray = make(conn, merchant="Nexflix", day="2026-10-05")
    assert member_ids(conn, c) == [c]
    db.update_transaction(conn, stray, {"merchant": "Netflix"})
    assert member_ids(conn, c) == sorted([stray, c])
    db.update_transaction(conn, stray, {"amount": "20.00"})
    assert member_ids(conn, c) == [c]
    db.update_transaction(conn, stray, {"amount": "15.49", "transaction_type": "Income"})
    assert member_ids(conn, c) == [c]
    db.update_transaction(conn, stray, {"notes": "x", "transaction_type": "Expense"})
    assert member_ids(conn, c) == sorted([stray, c])
    db.update_transaction(conn, stray, {"notes": "no relink needed"})
    assert member_ids(conn, c) == sorted([stray, c])


def test_unlink_sticks(conn):
    a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    db.unlink_recurring(conn, a)
    assert member_ids(conn, c) == [b, c]
    db.update_transaction(conn, a, {"merchant": "Netflix", "amount": "15.49"})
    db.soft_delete_transactions(conn, [a])
    db.restore_transactions(conn, [a])
    db.set_recurrence(conn, c, rule(end_type="on_date", end_date="2027-01-01"))
    assert member_ids(conn, c) == [b, c]


def test_unlinked_transaction_may_join_a_different_rule(conn):
    a = make(conn, merchant="Apple", amount="9.99", day="2026-10-03")
    c = make(conn, merchant="Apple", amount="9.99", day="2026-11-03")
    d = make(conn, merchant="Apple", amount="4.00", day="2026-11-04")
    db.set_recurrence(conn, c, rule())
    db.set_recurrence(conn, d, rule())
    assert item(conn, a)["recurring_transaction_id"] == c
    db.unlink_recurring(conn, a)
    assert item(conn, a)["recurring_transaction_id"] == d


def test_unlink_errors(conn):
    a, _b, c = netflix_history(conn)
    with pytest.raises(db.RecurrenceUnlinkError):
        db.unlink_recurring(conn, a)  # no rule yet
    db.set_recurrence(conn, c, rule())
    with pytest.raises(db.RecurrenceUnlinkError):
        db.unlink_recurring(conn, c)  # the holder
    db.unlink_recurring(conn, a)
    with pytest.raises(db.RecurrenceUnlinkError):
        db.unlink_recurring(conn, a)  # already unlinked


def test_update_applies_recurrence_and_unlink_together_with_columns(conn):
    a, b, c = netflix_history(conn)
    got = updated(conn, c, {"recurrence": rule(), "notes": "hi"})
    assert got["recurrence"]["anchor_date"] == "2026-11-05" and got["notes"] == "hi"
    assert updated(conn, a, {"recurring_transaction_id": None})["recurring_transaction_id"] is None
    assert updated(conn, c, {"recurrence": None})["recurrence"] is None
    assert db.update_transaction(conn, 99, {"recurring_transaction_id": None}) is None
    db.soft_delete_transactions(conn, [b])
    assert db.update_transaction(conn, b, {"recurring_transaction_id": None}) is None
    assert db.update_transaction(conn, 99, {"recurrence": rule()}) is None


def test_update_rejects_unlinking_before_changing_anything(conn):
    a, _b, _c = netflix_history(conn)
    with pytest.raises(db.RecurrenceUnlinkError):
        db.update_transaction(conn, a, {"notes": "keep", "recurring_transaction_id": None})
    assert item(conn, a)["notes"] is None


def test_split_parts_are_evaluated(conn):
    a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    first, second = split(conn, c, [
        {"merchant": "Netflix", "amount": "10.00", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"},
        {"merchant": "Gift", "amount": "5.49", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"}])
    assert first == c and item(conn, c)["recurrence"] is not None
    assert item(conn, second)["recurring_transaction_id"] is None
    assert member_ids(conn, c) == [a, b, c]
    third = split(conn, a, [
        {"merchant": "Netflix", "amount": "5", "transaction_type": "Expense", "transaction_date": "2026-09-05"},
        {"merchant": "Netflix", "amount": "10.49", "transaction_type": "Expense", "transaction_date": "2026-09-05"}])
    assert item(conn, third[1])["recurring_transaction_id"] == c


def test_relink_with_no_transactions_is_a_no_op(conn):
    db._relink(conn, [])


# ---- month query ----

TODAY = Date(2026, 12, 21)


def occurrences(conn, month="2026-12-01", today=TODAY):
    return db.list_recurring(conn, Date.fromisoformat(month), today)


def test_occurrences_of_a_monthly_rule(conn):
    c = make(conn, merchant="Allstate", amount="412", day="2026-11-15")
    db.set_recurrence(conn, c, rule())
    got = occurrences(conn)
    [o] = got["occurrences"]
    assert (o["expected_date"], o["recurring_transaction_id"], o["merchant"]) == ("2026-12-15", c, "Allstate")
    assert (o["amount"], o["account"], o["transaction_type"]) == ("412", "Amex Gold", "Expense")
    assert (o["status"], o["posted_date"], o["matched_transaction_id"], o["matched_amount"]) == (
        "late", None, None, None)
    assert o["recurrence"]["frequency"] == "monthly"


def test_account_prefers_the_friendly_name(conn):
    c = make(conn)
    conn.execute("UPDATE transactions SET friendly_account_name = 'Fun card' WHERE id = ?", (c,))
    db.set_recurrence(conn, c, rule())
    assert occurrences(conn, "2026-11-01")["occurrences"][0]["account"] == "Fun card"


def test_history_shows_in_past_months(conn):
    _a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    [o] = occurrences(conn, "2026-10-01")["occurrences"]
    assert (o["expected_date"], o["status"], o["matched_transaction_id"], o["posted_date"]) == (
        "2026-10-05", "on_time", b, "2026-10-05")
    assert occurrences(conn, "2026-08-01")["occurrences"] == []


def test_statuses(conn):
    paid = make(conn, merchant="Rent", amount="1850", day="2026-12-01", kind="Expense")
    db.set_recurrence(conn, paid, rule())
    gym = make(conn, merchant="Gym", amount="29", day="2026-12-04")
    db.set_recurrence(conn, gym, rule("biweekly"))
    make(conn, merchant="Gym", amount="29", day="2026-12-23")  # 5 days after the 18th
    prime = make(conn, merchant="Prime", amount="139", day="2025-12-19")
    db.set_recurrence(conn, prime, rule("yearly"))
    pay = make(conn, merchant="Payroll", amount="3200", day="2026-12-11", kind="Income")
    db.set_recurrence(conn, pay, rule("biweekly"))
    by = {(o["merchant"], o["expected_date"]): o for o in occurrences(conn)["occurrences"]}
    assert by["Rent", "2026-12-01"]["status"] == "on_time"
    assert by["Gym", "2026-12-18"]["status"] == "late"
    assert by["Gym", "2026-12-18"]["posted_date"] == "2026-12-23"
    assert by["Prime", "2026-12-19"]["status"] == "pending"  # 2 days past, within grace
    assert by["Payroll", "2026-12-25"]["status"] == "pending"  # still to come


def test_summary_totals_and_order(conn):
    for merchant, amount, day, kind in (("A", "100", "2026-11-14", "Expense"),
                                        ("B", "50.50", "2026-11-01", "Expense"),
                                        ("C", "3200", "2026-11-20", "Income")):
        db.set_recurrence(conn, make(conn, merchant=merchant, amount=amount, day=day, kind=kind), rule())
    got = occurrences(conn, today=Date(2026, 12, 10))
    assert [o["merchant"] for o in got["occurrences"]] == ["B", "A", "C"]
    assert got["summary"] == {"on_time": 0, "late": 1, "pending": 2,
                              "expected_out": "150.50", "expected_in": "3200"}


def test_empty_month_summary(conn):
    assert occurrences(conn)["summary"] == {
        "on_time": 0, "late": 0, "pending": 0, "expected_out": "0", "expected_in": "0"}


def test_two_recurring_transactions_from_one_merchant(conn):
    for month in (10, 11, 12):
        make(conn, merchant="Apple", amount="9.99", day=f"2026-{month}-03")
        make(conn, merchant="Apple", amount="6.99", day=f"2026-{month}-03")
    db.set_recurrence(conn, 1, rule(amount="9.99"))
    db.set_recurrence(conn, 2, rule(amount="6.99"))
    got = occurrences(conn)["occurrences"]
    assert [(o["recurring_transaction_id"], o["matched_amount"]) for o in got] == [(1, "9.99"), (2, "6.99")]


def test_unlinked_transaction_does_not_satisfy_a_date(conn):
    _a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    db.unlink_recurring(conn, b)
    [o] = occurrences(conn, "2026-10-01")["occurrences"]
    assert o["matched_transaction_id"] is None and o["status"] == "late"


def test_deleted_member_does_not_satisfy_a_date(conn):
    _a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    db.soft_delete_transactions(conn, [b])
    [o] = occurrences(conn, "2026-10-01")["occurrences"]
    assert o["matched_transaction_id"] is None


def test_late_post_in_the_next_month_still_matches(conn):
    c = make(conn, merchant="Rent", amount="1850", day="2026-10-31")
    db.set_recurrence(conn, c, rule())
    make(conn, merchant="Rent", amount="1850", day="2026-11-10")
    [o] = occurrences(conn, "2026-10-01")["occurrences"]
    assert (o["expected_date"], o["status"], o["posted_date"]) == ("2026-10-31", "on_time", "2026-10-31")
    [n] = occurrences(conn, "2026-11-01")["occurrences"]
    assert (n["expected_date"], n["posted_date"], n["status"]) == ("2026-11-30", None, "late")
    assert n["matched_transaction_id"] is None


def test_restored_holder_brings_back_its_members(conn):
    a, b, c = netflix_history(conn)
    db.set_recurrence(conn, c, rule())
    db.soft_delete_transactions(conn, [c])
    db.restore_transactions(conn, [c])
    assert member_ids(conn, c) == [a, b, c]
