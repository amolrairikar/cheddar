"""Rule storage, pinned fields, rule effects and applying rules in the database layer."""

import json
import sqlite3
from contextlib import closing
from decimal import Decimal

import db
import pytest
from email_parser.parsing.models import Transaction


@pytest.fixture
def conn(tmp_path):
    with closing(db.connect(str(tmp_path / "t.db"))) as c:
        yield c


def rows(conn, sql, params=()):
    return conn.execute(sql, params).fetchall()


def make(conn, merchant="Netflix", amount="-15.49", day="2026-11-05", kind="Expense", **kwargs):
    return db.create_transaction(
        conn, merchant=merchant, amount=amount, transaction_type=kind,
        transaction_date=day, account="Amex Gold", **kwargs)["id"]


def pinned(conn, transaction_id):
    return rows(conn, "SELECT pinned_fields FROM transactions WHERE id = ?", (transaction_id,))[0][0]


# ---- storage and upgrade (1.1) ----

def make_pre_pin_db(path):
    """A database from before rules: the edits users made are in it, with nothing pinned."""
    definition = db._TRANSACTIONS_DEFINITION.replace(",\n    pinned_fields TEXT", "")
    assert "pinned_fields" not in definition
    with closing(sqlite3.connect(path)) as raw, raw:
        raw.execute(f"CREATE TABLE transactions {definition}")
        raw.execute("CREATE TABLE transaction_tags (transaction_id INTEGER NOT NULL"
                    " REFERENCES transactions(id) ON DELETE CASCADE, tag TEXT NOT NULL,"
                    " PRIMARY KEY (transaction_id, tag))")
        raw.executemany(
            "INSERT INTO transactions (id, source_email_id, original_merchant, original_amount,"
            " original_account_name, transaction_timestamp, merchant, category, transaction_type,"
            " notes, reviewed_at) VALUES (?, ?, 'M', '-1.00', 'Chase', 'T', ?, ?, ?, ?, ?)",
            [(1, "<1@x>", "Edited", "Groceries", None, None, None),
             (2, "<2@x>", None, None, None, None, None),
             (3, "<3@x>", None, None, "Income", "a note", "2026-11-01T00:00:00+00:00"),
             (4, "<4@x>", None, None, None, None, None)])
        raw.execute("INSERT INTO transaction_tags VALUES (4, 'trip')")


def test_new_database_has_rule_storage(conn):
    columns = {r[1] for r in rows(conn, "PRAGMA table_info(transactions)")}
    assert "pinned_fields" in columns
    assert rows(conn, "SELECT count(*) FROM rules") == [(0,)]
    assert rows(conn, "SELECT count(*) FROM transaction_rule_effects") == [(0,)]


def test_old_database_is_upgraded_with_pins_seeded_from_existing_values(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_pin_db(path)
    with closing(db.connect(path)) as c:
        assert rows(c, "SELECT id, pinned_fields FROM transactions ORDER BY id") == [
            (1, "merchant,category"), (2, None), (3, "transaction_type,notes,reviewed"),
            (4, "tags")]
        assert rows(c, "SELECT count(*) FROM rules") == [(0,)]
        assert rows(c, "SELECT count(*) FROM transaction_rule_effects") == [(0,)]
        assert rows(c, "SELECT merchant, category FROM transactions WHERE id = 1") == [
            ("Edited", "Groceries")]


def test_pins_are_seeded_only_once(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_pin_db(path)
    with closing(db.connect(path)) as c, c:
        c.execute("UPDATE transactions SET category = NULL, pinned_fields = 'merchant'"
                  " WHERE id = 1")
    with closing(db.connect(path)) as c:
        assert pinned(c, 1) == "merchant"
        assert rows(c, "SELECT category FROM transactions WHERE id = 1") == [(None,)]


def test_pin_seeding_skipped_when_another_connection_added_the_column(tmp_path):
    path = str(tmp_path / "old.db")
    make_pre_pin_db(path)
    with closing(sqlite3.connect(path)) as other, other:
        other.execute("ALTER TABLE transactions ADD COLUMN pinned_fields TEXT")
    raw = sqlite3.connect(path)
    db._add_pinned_fields(raw)
    assert not raw.in_transaction
    assert rows(raw, "SELECT DISTINCT pinned_fields FROM transactions") == [(None,)]
    raw.close()


def test_failed_pin_seeding_leaves_no_column(tmp_path, monkeypatch):
    path = str(tmp_path / "old.db")
    make_pre_pin_db(path)
    monkeypatch.setattr(db, "_SEED_PINS", (("merchant", "nonsense IS NOT NULL"),))
    raw = sqlite3.connect(path)
    with pytest.raises(sqlite3.OperationalError):
        db._add_pinned_fields(raw)
    assert not raw.in_transaction
    assert "pinned_fields" not in {r[1] for r in rows(raw, "PRAGMA table_info(transactions)")}
    raw.close()


def test_rule_effects_cascade_with_rule_and_transaction(conn):
    transaction_id = make(conn)
    conn.execute("INSERT INTO rules (name, position, conditions, actions, created_at)"
                 " VALUES ('r', 1, '[]', '{}', 'now')")
    conn.execute("INSERT INTO transaction_rule_effects (transaction_id, field, rule_id)"
                 " VALUES (?, 'category', 1)", (transaction_id,))
    conn.execute("DELETE FROM rules WHERE id = 1")
    assert rows(conn, "SELECT count(*) FROM transaction_rule_effects") == [(0,)]


# ---- pinning by client edits (1.2) ----

def edit(conn, transaction_id, changes, **kwargs):
    item = db.update_transaction(conn, transaction_id, changes, **kwargs)
    assert item is not None
    return item


def test_client_edits_pin_each_changed_field_in_listed_order(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"notes": "n", "category": "Dining"})
    assert pinned(conn, transaction_id) == "category,notes"
    item = edit(conn, transaction_id, {"merchant": "Netflix Inc", "tags": ["tv"], "reviewed": True,
                                       "transaction_type": "Income"})
    assert pinned(conn, transaction_id) == "merchant,category,transaction_type,notes,tags,reviewed"
    assert item["merchant"] == "Netflix Inc"


def test_unchanged_value_does_not_pin(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"category": "Dining", "tags": ["tv"], "notes": "n"}, pin=False)
    edit(conn, transaction_id, {"category": "dining", "notes": "n", "tags": ["tv"],
                                "transaction_type": "Expense", "merchant": None,
                                "reviewed": False})
    assert pinned(conn, transaction_id) is None


def test_reverting_and_clearing_pin(conn):
    transaction_id = make(conn, category="Dining", notes="n")
    edit(conn, transaction_id, {"merchant": "X"})
    edit(conn, transaction_id, {"merchant": None, "category": None, "notes": None})
    assert pinned(conn, transaction_id) == "merchant,category,notes"


def test_unreviewing_pins_reviewed(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"reviewed": True})
    edit(conn, transaction_id, {"reviewed": False})
    assert pinned(conn, transaction_id) == "reviewed"


def test_amount_date_and_recurrence_edits_do_not_pin(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"amount": "-1.00", "transaction_date": "2026-11-06"})
    assert pinned(conn, transaction_id) is None


def test_engine_writes_do_not_pin(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"category": "Dining", "tags": ["a"], "reviewed": True,
                                "merchant": "Z", "notes": "n", "transaction_type": "Income"},
         pin=False)
    assert pinned(conn, transaction_id) is None


def test_editing_an_unknown_or_deleted_transaction_pins_nothing(conn):
    transaction_id = make(conn)
    db.soft_delete_transactions(conn, [transaction_id])
    assert db.update_transaction(conn, transaction_id, {"category": "Dining"}) is None
    assert db.update_transaction(conn, 99, {"category": "Dining"}) is None
    assert pinned(conn, transaction_id) is None


def test_pinning_forgets_the_rule_that_set_the_field(conn):
    transaction_id = make(conn)
    conn.execute("INSERT INTO rules (name, position, conditions, actions, created_at)"
                 " VALUES ('r', 1, '[]', '{}', 'now')")
    conn.executemany(
        "INSERT INTO transaction_rule_effects (transaction_id, field, detail, rule_id)"
        " VALUES (?, ?, ?, 1)",
        [(transaction_id, "category", ""), (transaction_id, "merchant", ""),
         (transaction_id, "tags", "a"), (transaction_id, "tags", "b")])
    edit(conn, transaction_id, {"category": "Dining", "tags": ["c"]})
    assert rows(conn, "SELECT field, detail FROM transaction_rule_effects") == [("merchant", "")]


def test_restored_transaction_keeps_its_pins(conn):
    transaction_id = make(conn)
    edit(conn, transaction_id, {"category": "Dining"})
    db.soft_delete_transactions(conn, [transaction_id])
    db.restore_transactions(conn, [transaction_id])
    assert pinned(conn, transaction_id) == "category"


# ---- rules follow category renames and deletions (1.3) ----

def add_rule(conn, actions, name="r", enabled=1, position=None, conditions=()):
    position = position or rows(conn, "SELECT count(*) + 1 FROM rules")[0][0]
    return conn.execute(
        "INSERT INTO rules (name, position, enabled, conditions, actions, created_at)"
        " VALUES (?, ?, ?, ?, ?, 'now')",
        (name, position, enabled, db._rule_json(list(conditions)), db._rule_json(actions))
    ).lastrowid


def actions_of(conn, rule_id):
    return json.loads(rows(conn, "SELECT actions FROM rules WHERE id = ?", (rule_id,))[0][0])


def enabled_of(conn, rule_id):
    return rows(conn, "SELECT enabled FROM rules WHERE id = ?", (rule_id,))[0][0]


def test_rename_follows_in_field_actions_and_split_parts(conn):
    fields = add_rule(conn, {"fields": {"category": "dining", "tags": ["x"]}})
    parts = add_rule(conn, {"split": [{"percent": "50", "category": "Dining"},
                                      {"remainder": True, "category": "Gas"},
                                      ]})
    other = add_rule(conn, {"fields": {"category": "Gas"}})
    db.update_category(conn, "Dining", {"name": "Restaurants"})
    assert actions_of(conn, fields) == {"fields": {"category": "Restaurants", "tags": ["x"]}}
    assert actions_of(conn, parts)["split"][0]["category"] == "Restaurants"
    assert actions_of(conn, parts)["split"][1]["category"] == "Gas"
    assert actions_of(conn, other) == {"fields": {"category": "Gas"}}


def test_rename_to_a_different_color_only_leaves_rules_alone(conn):
    rule_id = add_rule(conn, {"fields": {"category": "Dining"}})
    db.update_category(conn, "Dining", {"color": "#000000"})
    assert actions_of(conn, rule_id) == {"fields": {"category": "Dining"}}


def test_delete_drops_the_action_and_disables_a_rule_left_empty(conn):
    only = add_rule(conn, {"fields": {"category": "Gas"}})
    with_more = add_rule(conn, {"fields": {"category": "Gas", "merchant": "Shell"}})
    db.delete_category(conn, "Gas")
    assert actions_of(conn, only) == {"fields": {}}
    assert enabled_of(conn, only) == 0
    assert actions_of(conn, with_more) == {"fields": {"merchant": "Shell"}}
    assert enabled_of(conn, with_more) == 1


def test_delete_leaves_a_disabled_rule_disabled(conn):
    rule_id = add_rule(conn, {"fields": {"category": "Gas"}}, enabled=0)
    db.delete_category(conn, "Gas")
    assert enabled_of(conn, rule_id) == 0


def test_rename_and_delete_leave_unrelated_split_rules_alone(conn):
    rule_id = add_rule(conn, {"split": [{"percent": "30", "category": "Gas"},
                                        {"remainder": True, "category": None}]})
    db.update_category(conn, "Dining", {"name": "Restaurants"})
    db.delete_category(conn, "Shopping")
    assert actions_of(conn, rule_id)["split"][0]["category"] == "Gas"


def test_delete_empties_split_part_category(conn):
    rule_id = add_rule(conn, {"split": [{"percent": "30", "category": "Shopping"},
                                        {"remainder": True, "category": "Groceries"}]})
    db.delete_category(conn, "Shopping")
    assert actions_of(conn, rule_id)["split"] == [
        {"percent": "30", "category": None}, {"remainder": True, "category": "Groceries"}]
    assert enabled_of(conn, rule_id) == 1


def test_delete_forgets_rule_set_categories_but_keeps_other_effects(conn):
    transaction_id = make(conn, category="Gas")
    rule_id = add_rule(conn, {"fields": {"category": "Gas", "merchant": "Shell"}})
    conn.executemany(
        "INSERT INTO transaction_rule_effects (transaction_id, field, rule_id) VALUES (?, ?, ?)",
        [(transaction_id, "category", rule_id), (transaction_id, "merchant", rule_id)])
    db.delete_category(conn, "Gas")
    assert rows(conn, "SELECT field FROM transaction_rule_effects") == [("merchant",)]


# ---- applying rules (2.3) ----

def view(conn, transaction_id):
    [found] = [t for t in db.list_transactions(conn, False) if t["id"] == transaction_id]
    return found


def merchant_is(text, operator="contains"):
    return [{"field": "merchant", "operator": operator, "value": text}]


def effects(conn, transaction_id):
    return rows(conn, "SELECT field, detail, rule_id FROM transaction_rule_effects"
                " WHERE transaction_id = ? ORDER BY field, detail", (transaction_id,))


def test_rule_sets_every_kind_of_field_and_records_it(conn):
    transaction_id = make(conn, merchant="NETFLIX.COM")
    rule_id = add_rule(conn, {"fields": {
        "category": "Streaming", "merchant": "Netflix", "tags": ["tv", "sub"],
        "transaction_type": "Income", "notes": "monthly", "reviewed": True}},
        conditions=merchant_is("netflix"))
    result = db.apply_rules(conn)
    assert (result.changed, result.skipped) == (1, {})
    got = view(conn, transaction_id)
    assert (got["category"], got["merchant"], got["tags"], got["transaction_type"], got["notes"],
            got["reviewed"]) == ("Streaming", "Netflix", ["sub", "tv"], "Income", "monthly", True)
    assert effects(conn, transaction_id) == [
        ("category", "", rule_id), ("merchant", "", rule_id), ("notes", "", rule_id),
        ("reviewed", "", rule_id), ("tags", "sub", rule_id), ("tags", "tv", rule_id),
        ("transaction_type", "Expense", rule_id)]
    assert pinned(conn, transaction_id) is None


def test_applying_twice_changes_nothing_and_keeps_the_review_time(conn):
    transaction_id = make(conn)
    add_rule(conn, {"fields": {"category": "Streaming", "reviewed": True, "tags": ["a"]}})
    db.apply_rules(conn)
    before = rows(conn, "SELECT * FROM transactions")
    assert db.apply_rules(conn).changed == 0
    assert rows(conn, "SELECT * FROM transactions") == before
    assert view(conn, transaction_id)["reviewed"]


def test_editing_a_rule_reverts_then_recomputes(conn):
    transaction_id = make(conn)
    rule_id = add_rule(conn, {"fields": {"category": "Dining", "tags": ["a"], "reviewed": True,
                                         "merchant": "X", "notes": "n"}})
    db.apply_rules(conn)
    conn.execute("UPDATE rules SET actions = ? WHERE id = ?",
                 (db._rule_json({"fields": {"category": "Streaming", "tags": ["b"]}}), rule_id))
    assert db.apply_rules(conn).changed == 1
    got = view(conn, transaction_id)
    assert (got["category"], got["tags"], got["merchant"], got["notes"], got["reviewed"]) == (
        "Streaming", ["b"], "Netflix", None, False)
    assert effects(conn, transaction_id) == [
        ("category", "", rule_id), ("tags", "b", rule_id)]


def test_a_rule_that_stops_matching_is_reverted(conn):
    transaction_id = make(conn)
    rule_id = add_rule(conn, {"fields": {"category": "Dining"}}, conditions=merchant_is("netflix"))
    db.apply_rules(conn)
    conn.execute("UPDATE rules SET conditions = ? WHERE id = ?",
                 (db._rule_json(merchant_is("hulu")), rule_id))
    db.apply_rules(conn)
    assert view(conn, transaction_id)["category"] is None
    assert effects(conn, transaction_id) == []


def test_the_winning_rule_can_change_without_changing_the_value(conn):
    transaction_id = make(conn)
    first = add_rule(conn, {"fields": {"category": "Dining"}})
    second = add_rule(conn, {"fields": {"category": "Dining"}})
    db.apply_rules(conn)
    assert effects(conn, transaction_id) == [("category", "", first)]
    conn.execute("UPDATE rules SET enabled = 0 WHERE id = ?", (first,))
    assert db.apply_rules(conn).changed == 0
    assert effects(conn, transaction_id) == [("category", "", second)]


def test_disabled_rules_and_deleted_transactions_are_ignored(conn):
    live, gone = make(conn), make(conn)
    db.soft_delete_transactions(conn, [gone])
    add_rule(conn, {"fields": {"category": "Dining"}}, enabled=0)
    assert db.apply_rules(conn).changed == 0
    add_rule(conn, {"fields": {"category": "Gas"}})
    assert db.apply_rules(conn).changed == 1
    assert rows(conn, "SELECT id, category FROM transactions ORDER BY id") == [
        (live, "Gas"), (gone, None)]


def test_rules_overwrite_hand_edits_and_release_their_pins(conn):
    edited, plain = make(conn), make(conn)
    edit(conn, edited, {"category": "Groceries", "notes": "mine", "tags": ["mine"]})
    rule_id = add_rule(conn, {"fields": {"category": "Dining", "merchant": "N", "tags": ["x"]}})
    result = db.apply_rules(conn)
    assert (result.changed, result.skipped) == (2, {})
    got = view(conn, edited)
    assert (got["category"], got["merchant"], got["tags"], got["notes"]) == (
        "Dining", "N", ["mine", "x"], "mine")
    assert ("category", "", rule_id) in effects(conn, edited)
    assert pinned(conn, edited) == "notes"
    assert view(conn, plain)["category"] == "Dining"


def test_a_hand_edit_lasts_until_the_next_run(conn):
    transaction_id = make(conn)
    add_rule(conn, {"fields": {"category": "Dining"}})
    db.apply_rules(conn)
    edit(conn, transaction_id, {"category": "Groceries"})
    assert view(conn, transaction_id)["category"] == "Groceries"
    assert pinned(conn, transaction_id) == "category"
    db.apply_rules(conn)
    assert view(conn, transaction_id)["category"] == "Dining"
    assert pinned(conn, transaction_id) is None


def test_only_the_given_transactions_are_applied(conn):
    first, second = make(conn), make(conn)
    add_rule(conn, {"fields": {"category": "Dining"}})
    assert db.apply_rules(conn, []).changed == 0
    assert db.apply_rules(conn, [second]).changed == 1
    assert view(conn, first)["category"] is None
    assert view(conn, second)["category"] == "Dining"


def test_tags_a_rule_did_not_add_are_kept(conn):
    transaction_id = make(conn)
    conn.execute("INSERT INTO transaction_tags VALUES (?, 'old')", (transaction_id,))
    rule_id = add_rule(conn, {"fields": {"tags": ["new"]}})
    db.apply_rules(conn)
    assert view(conn, transaction_id)["tags"] == ["new", "old"]
    conn.execute("UPDATE rules SET enabled = 0 WHERE id = ?", (rule_id,))
    db.apply_rules(conn)
    assert view(conn, transaction_id)["tags"] == ["old"]


def test_rule_renames_and_type_changes_update_recurring_membership(conn):
    holder = make(conn, merchant="Netflix")
    other = make(conn, merchant="NFLX*1234", day="2026-12-05")
    db.update_transaction(conn, holder, {"recurrence": dict.fromkeys(db._RULE_COLUMNS) | {
        "frequency": "monthly", "end_type": "never"}})
    assert view(conn, other)["recurring_transaction_id"] is None
    add_rule(conn, {"fields": {"merchant": "Netflix"}}, conditions=merchant_is("nflx"))
    db.apply_rules(conn)
    assert view(conn, other)["recurring_transaction_id"] == holder
    conn.execute("UPDATE rules SET actions = ?", (db._rule_json({"fields": {"transaction_type": "Income"}}),))
    db.apply_rules(conn)
    assert view(conn, other)["recurring_transaction_id"] is None


# ---- split rules (2.4) ----

COSTCO = [{"percent": "70", "category": "Groceries"}, {"remainder": True, "category": "Shopping"}]


def group_of(conn, transaction_id):
    return rows(conn, "SELECT split_group_id FROM transactions WHERE id = ?", (transaction_id,))[0][0]


def active(conn):
    return [t for t in db.list_transactions(conn, False)]


def test_split_rule_splits_by_percent_keeping_merchant_date_account_and_direction(conn):
    transaction_id = make(conn, merchant="COSTCO WHSE #118", amount="-200.00", day="2026-11-09")
    rule_id = add_rule(conn, {"split": COSTCO}, conditions=merchant_is("costco"))
    assert db.apply_rules(conn).changed == 2
    first, second = active(conn)
    assert (first["id"], first["amount"], first["category"]) == (transaction_id, "-140.00", "Groceries")
    assert (second["amount"], second["category"], second["reviewed"]) == ("-60.00", "Shopping", False)
    for part in (first, second):
        assert (part["merchant"], part["transaction_date"], part["transaction_type"],
                part["original_account_name"]) == ("COSTCO WHSE #118", "2026-11-09", "Expense",
                                                   "Amex Gold")
    assert group_of(conn, transaction_id) == group_of(conn, second["id"]) is not None
    assert effects(conn, transaction_id) == [("split", "", rule_id)]
    assert effects(conn, second["id"]) == [("split", "", rule_id)]
    assert pinned(conn, transaction_id) is None


def test_a_split_is_done_once_and_ends_the_plan(conn):
    transaction_id = make(conn, merchant="COSTCO", amount="-200.00")
    add_rule(conn, {"fields": {"category": "Dining", "tags": ["t"]}})
    add_rule(conn, {"split": COSTCO}, conditions=merchant_is("costco"))
    add_rule(conn, {"fields": {"notes": "late"}})
    db.apply_rules(conn)
    assert len(active(conn)) == 2
    assert db.apply_rules(conn).changed == 0
    assert len(active(conn)) == 2
    first = view(conn, transaction_id)
    assert (first["category"], first["tags"], first["notes"]) == ("Groceries", [], None)


def test_split_rounding_is_absorbed(conn):
    make(conn, merchant="COSTCO", amount="-100.01")
    add_rule(conn, {"split": [{"percent": "50", "category": None}, {"remainder": True}]})
    db.apply_rules(conn)
    amounts = [t["amount"] for t in active(conn)]
    assert sorted(amounts) == ["-50.00", "-50.01"]
    assert sum(map(Decimal, amounts)) == Decimal("-100.01")


def test_a_split_of_a_positive_amount_keeps_the_direction(conn):
    make(conn, merchant="REFUND", amount="40.00", kind="Income")
    add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]})
    db.apply_rules(conn)
    assert [(t["amount"], t["transaction_type"]) for t in active(conn)] == [
        ("20.00", "Income"), ("20.00", "Income")]


def test_a_transaction_without_a_type_is_split_by_the_sign_of_its_amount(conn):
    conn.execute("INSERT INTO transactions (original_merchant, original_amount,"
                 " original_account_name, transaction_timestamp)"
                 " VALUES ('M', '-10.00', 'A', '2026-11-01T00:00:00+00:00')")
    add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]})
    db.apply_rules(conn)
    assert [t["transaction_type"] for t in active(conn)] == ["Expense", "Expense"]


def test_reviewed_and_already_split_transactions_are_not_split_but_edited_ones_are(conn):
    edited, reviewed, user_split, plain = (make(conn, merchant="COSTCO", amount="-10.00")
                                           for _ in range(4))
    edit(conn, edited, {"notes": "n"})
    edit(conn, reviewed, {"reviewed": True})
    db.split_transaction(conn, user_split, [
        {"merchant": "COSTCO", "amount": "-4.00", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"},
        {"merchant": "COSTCO", "amount": "-6.00", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"}])
    split_rule = add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]})
    follow_up = add_rule(conn, {"fields": {"category": "Dining"}})
    result = db.apply_rules(conn)
    assert result.skipped == {split_rule: 1}
    assert view(conn, reviewed)["amount"] == "-10.00"
    assert view(conn, edited)["amount"] == "-5.00"
    assert view(conn, reviewed)["category"] == "Dining"
    assert rows(conn, "SELECT count(*) FROM transactions WHERE split_group_id IS NOT NULL")[0][0] == 6
    assert view(conn, plain)["amount"] == "-5.00"
    assert effects(conn, user_split) == []
    assert rows(conn, "SELECT count(*) FROM transaction_rule_effects WHERE rule_id = ?",
                (follow_up,)) == [(1,)]


def test_a_split_that_would_make_a_part_negative_is_skipped(conn):
    transaction_id = make(conn, amount="-0.10")
    rule_id = add_rule(conn, {"split": [{"percent": "5"}] * 19 + [{"remainder": True}]})
    assert db.apply_rules(conn).skipped == {rule_id: 1}
    assert view(conn, transaction_id)["amount"] == "-0.10"


def test_a_review_set_by_an_earlier_rule_does_not_block_a_split(conn):
    transaction_id = make(conn, amount="-10.00")
    marker = add_rule(conn, {"fields": {"reviewed": True, "category": "Dining"}})
    db.apply_rules(conn)
    assert view(conn, transaction_id)["reviewed"]
    add_rule(conn, {"split": [{"percent": "50", "category": "Gas"}, {"remainder": True}]})
    db.apply_rules(conn)
    parts = active(conn)
    assert [(t["amount"], t["reviewed"], t["category"]) for t in parts] == [
        ("-5.00", False, "Gas"), ("-5.00", False, None)]
    assert marker not in {r[2] for r in effects(conn, transaction_id)}


def test_deleting_the_rule_keeps_the_split(conn):
    transaction_id = make(conn, amount="-10.00")
    rule_id = add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]})
    db.apply_rules(conn)
    conn.execute("DELETE FROM rules WHERE id = ?", (rule_id,))
    assert db.apply_rules(conn).changed == 0
    assert len(active(conn)) == 2
    assert effects(conn, transaction_id) == []


def test_a_split_the_user_undid_is_not_split_again(conn):
    transaction_id = make(conn, amount="-10.00")
    add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]})
    db.apply_rules(conn)
    [_, second] = active(conn)
    db.soft_delete_transactions(conn, [second["id"]])
    assert db.apply_rules(conn).changed == 0
    assert [t["id"] for t in active(conn)] == [transaction_id]


def test_matched_counts_ignore_disabled_state_deleted_rows_and_split_parts(conn):
    make(conn, merchant="COSTCO", amount="-10.00")
    gone = make(conn, merchant="COSTCO")
    make(conn, merchant="Shell")
    db.soft_delete_transactions(conn, [gone])
    split = add_rule(conn, {"split": [{"percent": "50"}, {"remainder": True}]},
                     conditions=merchant_is("costco"))
    off = add_rule(conn, {"fields": {"category": "Gas"}}, enabled=0, conditions=merchant_is("shell"))
    assert db.matched_counts(conn) == {split: 1, off: 1}
    db.apply_rules(conn)
    assert db.matched_counts(conn) == {split: 1, off: 1}


def test_a_rule_set_type_goes_back_to_the_type_the_transaction_started_with(conn):
    by_hand = make(conn, amount="12.50")
    parsed = db.create_transaction(conn, merchant="Netflix", amount="-1.00",
                                   transaction_type="Expense", transaction_date="2026-11-05",
                                   account="A")["id"]
    conn.execute("UPDATE transactions SET transaction_type = NULL WHERE id = ?", (parsed,))
    rule_id = add_rule(conn, {"fields": {"transaction_type": "Income"}})
    db.apply_rules(conn)
    assert [view(conn, i)["transaction_type"] for i in (by_hand, parsed)] == ["Income", "Income"]
    assert effects(conn, parsed) == [("transaction_type", "", rule_id)]
    conn.execute("UPDATE rules SET enabled = 0")
    db.apply_rules(conn)
    assert [view(conn, i)["transaction_type"] for i in (by_hand, parsed)] == ["Expense", None]


# ---- hooks (3.1) ----

def test_created_restored_and_saved_transactions_are_ruled(conn):
    rule_id = add_rule(conn, {"fields": {"category": "Gas"}}, conditions=merchant_is("shell"))
    created = db.create_transaction(
        conn, merchant="Shell Oil", amount="30.00", transaction_type="Expense",
        transaction_date="2026-11-05", account="A")
    assert created["category"] == "Gas"
    assert effects(conn, created["id"]) == [("category", "", rule_id)]
    other = make(conn, merchant="Hulu")
    db.soft_delete_transactions(conn, [other])
    conn.execute("UPDATE transactions SET original_merchant = 'Shell 5' WHERE id = ?", (other,))
    assert view_deleted(conn, other)["category"] is None
    assert db.restore_transactions(conn, [other, created["id"], 99]) == [other]
    assert view(conn, other)["category"] == "Gas"
    db.save_transaction(conn, tx("SHELL STATION", "-40.00"), "<new@x>")
    saved = [t for t in db.list_transactions(conn, False) if t["merchant"] == "SHELL STATION"]
    assert [t["category"] for t in saved] == ["Gas"]


def view_deleted(conn, transaction_id):
    return next(t for t in db.list_transactions(conn, True) if t["id"] == transaction_id)


def tx(merchant, amount):
    return Transaction(merchant=merchant, amount=Decimal(amount), account="Chase 1234",
                       timestamp="2026-11-05T12:00:00+00:00")


def test_a_duplicate_email_is_not_ruled_again(conn):
    db.save_transaction(conn, tx("SHELL", "-40.00"), "<dup@x>")
    rule_id = add_rule(conn, {"fields": {"category": "Gas"}}, conditions=merchant_is("shell"))
    conn.execute("UPDATE transactions SET category = 'Auto'")
    db.save_transaction(conn, tx("SHELL", "-40.00"), "<dup@x>")
    assert rows(conn, "SELECT category FROM transactions") == [("Auto",)]
    assert rule_id


def test_values_given_when_creating_by_hand_are_recorded_and_overwritten(conn):
    quiet = db.create_transaction(
        conn, merchant="Other", amount="1.00", transaction_type="Expense",
        transaction_date="2026-11-05", account="A", category="Auto", notes="mine", tags=["a"])
    assert pinned(conn, quiet["id"]) == "category,notes,tags"
    assert (quiet["category"], quiet["notes"], quiet["tags"]) == ("Auto", "mine", ["a"])
    conn.execute("DELETE FROM transactions")
    add_rule(conn, {"fields": {"category": "Gas", "notes": "rule", "tags": ["r"],
                               "merchant": "Renamed"}})
    created = db.create_transaction(
        conn, merchant="Shell", amount="1.00", transaction_type="Expense",
        transaction_date="2026-11-05", account="A", category="Auto", notes="mine", tags=["a", "a"])
    assert pinned(conn, created["id"]) is None
    assert (created["category"], created["notes"], created["tags"], created["merchant"]) == (
        "Gas", "rule", ["a", "r"], "Renamed")
    bare = db.create_transaction(
        conn, merchant="Shell", amount="1.00", transaction_type="Expense",
        transaction_date="2026-11-05", account="A")
    assert pinned(conn, bare["id"]) is None
    assert (bare["category"], bare["notes"], bare["tags"]) == ("Gas", "rule", ["r"])


# ---- rule operations (4.2) ----

def new_rule(conn, name="r", conditions=None, actions=None, **kwargs):
    return db.create_rule(
        conn, name=name, conditions=conditions or merchant_is("netflix"),
        actions=actions or {"fields": {"category": "Dining"}}, **kwargs)


def positions(conn):
    return rows(conn, "SELECT name, position FROM rules ORDER BY position")


def test_create_puts_the_rule_last_and_applies_it(conn):
    transaction_id = make(conn)
    made = new_rule(conn, name="a")
    assert made["rule"] == {
        "id": 1, "name": "a", "position": 1, "enabled": True, "conditions": merchant_is("netflix"),
        "actions": {"fields": {"category": "Dining"}}, "matched_count": 1}
    assert made["result"] == {"changed": 1, "skipped": 0}
    assert new_rule(conn, name="b")["rule"]["position"] == 2
    assert view(conn, transaction_id)["category"] == "Dining"
    assert rows(conn, "SELECT created_at FROM rules WHERE id = 1")[0][0].startswith("20")


def test_create_at_a_position_shifts_later_rules_down(conn):
    new_rule(conn, name="a")
    new_rule(conn, name="b")
    assert new_rule(conn, name="top", position=1)["rule"]["position"] == 1
    assert new_rule(conn, name="mid", position=3)["rule"]["position"] == 3
    assert positions(conn) == [("top", 1), ("a", 2), ("mid", 3), ("b", 4)]
    assert new_rule(conn, name="end", position=5)["rule"]["position"] == 5


def test_create_past_the_end_is_rejected(conn):
    with pytest.raises(db.RuleRequestError, match="between 1 and 1"):
        new_rule(conn, position=2)
    assert rows(conn, "SELECT count(*) FROM rules") == [(0,)]


def test_create_stores_categories_as_the_list_spells_them_and_rejects_unknown_ones(conn):
    made = new_rule(conn, actions={"fields": {"category": "dining"}})
    assert made["rule"]["actions"] == {"fields": {"category": "Dining"}}
    made = new_rule(conn, actions={"split": [{"percent": "50", "category": "gas"},
                                             {"remainder": True, "category": None}]})
    assert made["rule"]["actions"]["split"][0]["category"] == "Gas"
    with pytest.raises(db.UnknownCategoryError):
        new_rule(conn, actions={"fields": {"category": "Hobbies"}})
    assert rows(conn, "SELECT count(*) FROM rules") == [(2,)]


def test_create_reports_changed_and_skipped(conn):
    ids = [make(conn) for _ in range(10)]
    for transaction_id in ids[:2]:
        edit(conn, transaction_id, {"category": "Groceries"})
    made = new_rule(conn)
    assert made["result"] == {"changed": 10, "skipped": 0}
    assert made["rule"]["matched_count"] == 10


def test_a_failing_backfill_leaves_nothing_behind(conn):
    ids = [make(conn) for _ in range(3)]
    conn.commit()
    conn.execute("CREATE TRIGGER fail BEFORE UPDATE ON transactions WHEN NEW.id = 3"
                 " BEGIN SELECT RAISE(ABORT, 'boom'); END")
    with pytest.raises(sqlite3.IntegrityError, match="boom"), conn:
        new_rule(conn)
    assert rows(conn, "SELECT count(*) FROM rules") == [(0,)]
    assert [view(conn, i)["category"] for i in ids] == [None, None, None]


def test_a_matching_rule_takes_over_the_fields_an_edited_transaction_has(conn):
    source = make(conn, merchant="NETFLIX.COM")
    edit(conn, source, {"merchant": "Netflix", "category": "Streaming", "notes": "mine"})
    made = new_rule(conn, actions={"fields": {"merchant": "Netflix", "category": "Streaming"}})
    assert pinned(conn, source) == "notes"
    assert made["result"] == {"changed": 0, "skipped": 0}
    assert view(conn, source)["applied_rules"] == [
        {"id": made["rule"]["id"], "name": "r", "fields": ["merchant", "category"]}]
    conn.execute("UPDATE rules SET actions = ?", (db._rule_json({"fields": {"category": "Dining"}}),))
    db.apply_rules(conn)
    assert (view(conn, source)["category"], view(conn, source)["merchant"]) == (
        "Dining", "NETFLIX.COM")


def test_a_rule_that_does_not_match_or_is_off_leaves_edits_recorded(conn):
    source = make(conn)
    edit(conn, source, {"category": "Streaming"})
    new_rule(conn, actions={"fields": {"category": "Dining"}}, enabled=False)
    new_rule(conn, actions={"fields": {"category": "Dining"}}, conditions=merchant_is("hulu"))
    assert pinned(conn, source) == "category"
    assert view(conn, source)["category"] == "Streaming"


def test_update_changes_only_what_is_sent_and_reapplies(conn):
    transaction_id = make(conn)
    made = new_rule(conn, name="a")["rule"]
    updated_rule = db.update_rule(conn, made["id"], {"name": "b", "enabled": False})
    assert (updated_rule["rule"]["name"], updated_rule["rule"]["enabled"]) == ("b", False)
    assert updated_rule["rule"]["conditions"] == made["conditions"]
    assert updated_rule["result"] == {"changed": 1, "skipped": 0}
    assert view(conn, transaction_id)["category"] is None
    again = db.update_rule(conn, made["id"], {
        "enabled": True, "conditions": merchant_is("netflix", "equals"),
        "actions": {"fields": {"category": "gas"}}})
    assert again["rule"]["actions"] == {"fields": {"category": "Gas"}}
    assert again["rule"]["conditions"] == merchant_is("netflix", "equals")
    assert view(conn, transaction_id)["category"] == "Gas"
    assert db.update_rule(conn, made["id"], {})["result"]["changed"] == 0


def test_update_of_an_unknown_rule_or_category_changes_nothing(conn):
    made = new_rule(conn)["rule"]
    with pytest.raises(db.UnknownRuleError):
        db.update_rule(conn, 99, {"name": "x"})
    with pytest.raises(db.UnknownCategoryError):
        db.update_rule(conn, made["id"], {"name": "x", "actions": {"fields": {"category": "Zzz"}}})
    assert rows(conn, "SELECT name FROM rules") == [("r",)]


def test_delete_reverts_what_the_rule_set_and_later_rules_take_over(conn):
    transaction_id = make(conn)
    first = new_rule(conn, name="first")["rule"]["id"]
    new_rule(conn, name="second", actions={"fields": {"category": "Gas", "notes": "n"}})
    new_rule(conn, name="third", conditions=merchant_is("hulu"))
    assert view(conn, transaction_id)["category"] == "Dining"
    assert db.delete_rule(conn, first) == 1
    got = view(conn, transaction_id)
    assert (got["category"], got["notes"]) == ("Gas", "n")
    assert positions(conn) == [("second", 1), ("third", 2)]
    assert rows(conn, "SELECT rule_id FROM transaction_rule_effects") == [(2,), (2,)]


def test_delete_can_keep_the_changes_and_pin_them(conn):
    transaction_id = make(conn)
    rule_id = new_rule(conn, actions={"fields": {"category": "Gas", "tags": ["x"]}})["rule"]["id"]
    new_rule(conn, name="later", actions={"fields": {"category": "Dining", "notes": "n"}})
    assert db.delete_rule(conn, rule_id, keep_changes=True) == 1
    got = view(conn, transaction_id)
    # The kept category is the user's own, so the later rule overwrites it; the tags stay.
    assert (got["category"], got["tags"], got["notes"]) == ("Dining", ["x"], "n")
    assert pinned(conn, transaction_id) == "tags"
    assert got["applied_rules"] == [
        {"id": 2, "name": "later", "fields": ["category", "notes"]}]


def test_delete_of_an_unknown_rule_changes_nothing(conn):
    new_rule(conn)
    with pytest.raises(db.UnknownRuleError):
        db.delete_rule(conn, 99)
    assert rows(conn, "SELECT count(*) FROM rules") == [(1,)]


def test_reorder_flips_which_rule_wins(conn):
    transaction_id = make(conn)
    new_rule(conn, name="dining")
    new_rule(conn, name="gas", actions={"fields": {"category": "Gas"}})
    assert view(conn, transaction_id)["category"] == "Dining"
    listed = db.reorder_rules(conn, [2, 1])
    assert [(r["id"], r["position"]) for r in listed] == [(2, 1), (1, 2)]
    assert view(conn, transaction_id)["category"] == "Gas"


@pytest.mark.parametrize("ids", [[1], [1, 1], [1, 2, 3], [1, 3], []])
def test_reorder_needs_every_rule_exactly_once(conn, ids):
    new_rule(conn)
    new_rule(conn)
    with pytest.raises(db.RuleRequestError, match="every rule"):
        db.reorder_rules(conn, ids)
    assert positions(conn) == [("r", 1), ("r", 2)]


def test_list_shows_matched_counts_for_disabled_rules_too(conn):
    make(conn)
    make(conn, merchant="Hulu")
    new_rule(conn, name="a")
    new_rule(conn, name="b", enabled=False, conditions=merchant_is("hulu"))
    assert [(r["name"], r["enabled"], r["matched_count"]) for r in db.list_rules(conn)] == [
        ("a", True, 1), ("b", False, 1)]
    assert db.list_rules(conn)[0]["position"] == 1


# ---- preview (4.2) ----

def snapshot(conn):
    return [rows(conn, f"SELECT * FROM {table} ORDER BY 1, 2")
            for table in ("transactions", "transaction_tags", "rules", "transaction_rule_effects")]


def test_preview_reports_counts_and_a_sample_and_writes_nothing(conn):
    ids = [make(conn) for _ in range(14)]
    for transaction_id in ids[:3]:
        edit(conn, transaction_id, {"category": "Groceries"})
    make(conn, merchant="Hulu")
    conn.commit()
    before = snapshot(conn)
    got = db.preview_rule(conn, name="p", conditions=merchant_is("netflix"),
                          actions={"fields": {"category": "Dining"}})
    assert (got["matched"], got["would_change"], got["unchanged"], got["skipped"]) == (
        14, 14, 0, 0)
    # Same day, so newest first is by id.
    assert [t["id"] for t in got["sample"]] == ids[::-1][:5]
    assert [t["category"] for t in got["sample"]] == ["Dining"] * 5
    assert {t["outcome"] for t in got["sample"]} == {"changes"}
    assert got["sample"][4]["applied_rules"][0]["name"] == "p"
    assert snapshot(conn) == before
    assert not conn.in_transaction


def test_preview_says_what_changes_and_orders_the_sample(conn):
    already = make(conn, day="2026-11-09")
    edit(conn, already, {"category": "Dining"})
    old = make(conn, day="2026-11-01")
    new = make(conn, day="2026-11-08")
    got = db.preview_rule(conn, name="p", conditions=merchant_is("netflix"),
                          actions={"fields": {"category": "Dining", "tags": ["tv"]}})
    assert (got["matched"], got["would_change"], got["unchanged"], got["skipped"]) == (3, 3, 0, 0)
    assert [t["id"] for t in got["sample"]] == [already, new, old]
    by_id = {t["id"]: t for t in got["sample"]}
    assert by_id[already]["changes"] == [{"field": "tags", "before": [], "after": ["tv"]}]
    assert by_id[new]["changes"] == [
        {"field": "category", "before": None, "after": "Dining"},
        {"field": "tags", "before": [], "after": ["tv"]}]


def test_preview_calls_out_transactions_that_already_have_the_result(conn):
    done = make(conn, day="2026-11-09")
    todo = make(conn, day="2026-11-01")
    edit(conn, done, {"category": "Dining"})
    got = db.preview_rule(conn, name="p", conditions=merchant_is("netflix"),
                          actions={"fields": {"category": "Dining"}})
    assert (got["matched"], got["would_change"], got["unchanged"]) == (2, 1, 1)
    assert [(t["id"], t["outcome"]) for t in got["sample"]] == [(todo, "changes"),
                                                                 (done, "unchanged")]
    assert got["sample"][1]["changes"] == []


def test_preview_of_a_split_counts_reviewed_as_skipped(conn):
    open_one = make(conn, amount="-10.00", day="2026-11-02")
    reviewed = make(conn, amount="-10.00", day="2026-11-03")
    edit(conn, reviewed, {"reviewed": True})
    got = db.preview_rule(
        conn, name="p", conditions=merchant_is("netflix"),
        actions={"split": [{"percent": 50, "category": "Dining"}, {"percent": 50}]})
    assert (got["matched"], got["would_change"], got["skipped"]) == (2, 1, 1)
    first, second = got["sample"]
    assert (first["id"], first["changes"]) == (
        open_one, [{"field": "split", "before": None, "after": 2}])
    assert (second["id"], second["outcome"]) == (reviewed, "skipped")


def test_preview_of_an_already_split_transaction_has_nothing_to_change(conn):
    make(conn, amount="-10.00")
    split = {"split": [{"percent": 50, "category": "Dining"}, {"percent": 50}]}
    made = new_rule(conn, actions=split)["rule"]
    conn.commit()
    got = db.preview_rule(conn, name="p", conditions=merchant_is("netflix"), actions=split,
                          rule_id=made["id"])
    assert got["matched"] == 1
    assert [t["changes"] for t in got["sample"]] == [[]]


def test_preview_with_nothing_matching_has_an_empty_sample(conn):
    make(conn)
    got = db.preview_rule(conn, name="p", conditions=merchant_is("zzz"),
                          actions={"fields": {"category": "Dining"}})
    assert got == {"matched": 0, "would_change": 0, "unchanged": 0, "skipped": 0, "sample": []}


def test_preview_of_an_edit_counts_the_rule_as_edited(conn):
    transaction_id = make(conn)
    made = new_rule(conn)["rule"]
    conn.commit()
    before = snapshot(conn)
    got = db.preview_rule(conn, name="p", conditions=merchant_is("hulu"),
                          actions={"fields": {"category": "Dining"}}, rule_id=made["id"])
    assert (got["matched"], got["would_change"]) == (0, 0)
    assert snapshot(conn) == before
    assert view(conn, transaction_id)["category"] == "Dining"


def test_preview_rejects_what_saving_would(conn):
    def preview(**kwargs):
        return db.preview_rule(conn, name="p", conditions=merchant_is("x"),
                               actions={"fields": {"notes": "n"}}, **kwargs)

    with pytest.raises(db.RuleRequestError, match="rule_id"):
        preview(rule_id=99)
    with pytest.raises(db.RuleRequestError, match="position"):
        preview(position=5)
    assert not conn.in_transaction


# ---- items (4.3) ----

def test_items_list_pins_and_the_rules_that_set_fields_in_position_order(conn):
    transaction_id = make(conn, merchant="COSTCO", amount="-10.00")
    edit(conn, transaction_id, {"notes": "n"})
    new_rule(conn, name="late", conditions=merchant_is("costco"),
             actions={"fields": {"reviewed": True, "tags": ["b", "a"], "merchant": "Costco"}})
    new_rule(conn, name="first", conditions=merchant_is("costco"),
             actions={"fields": {"category": "Gas", "tags": ["a"]}}, position=1)
    got = view(conn, transaction_id)
    assert got["pinned_fields"] == ["notes"]
    assert got["applied_rules"] == [
        {"id": 2, "name": "first", "fields": ["category", "tags"]},
        {"id": 1, "name": "late", "fields": ["merchant", "tags", "reviewed"]}]


def test_items_of_a_split_show_the_rule_and_every_item_type_has_the_new_keys(conn):
    transaction_id = make(conn, amount="-10.00")
    rule_id = new_rule(conn, actions={"split": [{"percent": "50"}, {"remainder": True}]})[
        "rule"]["id"]
    parts = [t for t in db.list_transactions(conn, False)]
    assert [t["applied_rules"] for t in parts] == [
        [{"id": rule_id, "name": "r", "fields": ["split"]}]] * 2
    assert parts[0]["id"] == transaction_id
    other = make(conn, merchant="Other")
    edited = db.update_transaction(conn, other, {"notes": "x"})
    parts = db.split_transaction(conn, other, [
        {"merchant": "O", "amount": "-5.00", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"},
        {"merchant": "O", "amount": "-10.49", "transaction_type": "Expense",
         "transaction_date": "2026-11-05"}])
    assert edited is not None
    assert parts is not None
    assert (edited["applied_rules"], edited["pinned_fields"]) == ([], ["notes"])
    assert [(p["applied_rules"], p["pinned_fields"]) for p in parts] == [
        ([], ["merchant", "notes"]), ([], [])]
