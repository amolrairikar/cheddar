"""SQLite storage for parsed transactions and investment positions."""

from __future__ import annotations

import calendar
import json
import sqlite3
import uuid
from collections.abc import Iterable, Mapping, Sequence
from contextlib import suppress
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any, cast

import recurrence
import rules as engine
from email_parser.parsing.models import PositionSummary, Transaction

DB_PATH = "./cheddar.db"

# The transactions table is defined once so that the upgrade can rebuild it identically.
# source_email_id is absent for transactions created by hand; UNIQUE still allows many NULLs.
_TRANSACTIONS_DEFINITION = """(
    id INTEGER PRIMARY KEY,
    source_email_id TEXT UNIQUE,
    original_merchant TEXT NOT NULL,
    original_amount TEXT NOT NULL,
    original_account_name TEXT NOT NULL,
    transaction_timestamp TEXT NOT NULL,
    category TEXT,
    transaction_type TEXT CHECK (transaction_type IN ('Income', 'Expense')),
    deleted_at TEXT,
    merchant TEXT,
    amount TEXT,
    friendly_account_name TEXT,
    reviewed_at TEXT,
    notes TEXT,
    transaction_date TEXT,
    split_group_id TEXT,
    pinned_fields TEXT,
    user_id TEXT REFERENCES users(user_id)
)"""

_TRANSACTION_COLUMNS = (
    "id", "source_email_id", "original_merchant", "original_amount", "original_account_name",
    "transaction_timestamp", "category", "transaction_type", "deleted_at", "merchant", "amount",
    "friendly_account_name", "reviewed_at", "notes", "transaction_date", "split_group_id",
    "pinned_fields", "user_id",
)

CATEGORY_GROUPS = ("Income", "Expenses")

# The tables whose rows belong to the user. Other tables belong through one of these.
_OWNED_TABLES = (
    "transactions", "investment_positions", "investment_accounts", "categories", "rules")

# The columns of ``users`` a caller sets; ``imap_password`` holds it encrypted.
_USER_FIELDS = (
    "first_name", "imap_user", "imap_password",
    "pending_folder", "processed_folder", "failed_folder")

# The fields a rule can set and so the user can pin by editing them, in the order they are listed.
PINNABLE_FIELDS = ("merchant", "category", "transaction_type", "notes", "tags", "reviewed")
# Every field a rule can have set, in the order a transaction lists them.
_EFFECT_FIELDS = (*PINNABLE_FIELDS, "split")

# Also used to add the column to a database created before categories had groups, so every
# category already in it lands in Expenses.
_CATEGORY_GROUP_DEFINITION = (
    "category_group TEXT NOT NULL DEFAULT 'Expenses' CHECK (category_group IN ('Income', 'Expenses'))")

SCHEMA = f"""
-- The one person using the app. ``singleton`` allows only one row.
CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    imap_user TEXT NOT NULL,
    imap_password TEXT NOT NULL,
    pending_folder TEXT NOT NULL,
    processed_folder TEXT NOT NULL,
    failed_folder TEXT NOT NULL,
    singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1)
);

CREATE TABLE IF NOT EXISTS transactions {_TRANSACTIONS_DEFINITION};

CREATE TABLE IF NOT EXISTS transaction_tags (
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    PRIMARY KEY (transaction_id, tag)
);

CREATE TABLE IF NOT EXISTS investment_positions (
    ticker TEXT NOT NULL,
    quantity TEXT NOT NULL,
    price TEXT NOT NULL,
    value TEXT NOT NULL,
    account TEXT NOT NULL,
    account_type TEXT NOT NULL,
    snapshot_date TEXT NOT NULL,
    PRIMARY KEY (account, ticker, snapshot_date)
);

CREATE TABLE IF NOT EXISTS investment_accounts (
    account TEXT PRIMARY KEY,
    friendly_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    name TEXT PRIMARY KEY COLLATE NOCASE,
    color TEXT,
    {_CATEGORY_GROUP_DEFINITION}
);

-- One-time changes already made to this database, so each runs once.
CREATE TABLE IF NOT EXISTS category_migrations (
    id TEXT PRIMARY KEY
);

-- The defaults already given to this database, so one that was deleted or renamed stays gone.
CREATE TABLE IF NOT EXISTS category_defaults_seeded (
    name TEXT PRIMARY KEY COLLATE NOCASE
);

-- The rule that makes a transaction recurring. merchant and direction are the criteria that
-- other transactions are matched against, as they were when the rule was set.
CREATE TABLE IF NOT EXISTS transaction_recurrence (
    transaction_id INTEGER PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    frequency TEXT NOT NULL CHECK (frequency IN (
        'weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom')),
    interval_every INTEGER CHECK (interval_every BETWEEN 1 AND 99),
    interval_unit TEXT CHECK (interval_unit IN ('days', 'weeks', 'months', 'years')),
    nth INTEGER CHECK (nth IN (1, 2, 3, 4, -1)),
    weekday INTEGER CHECK (weekday BETWEEN 0 AND 6),
    end_type TEXT NOT NULL CHECK (end_type IN ('never', 'on_date', 'after_count')),
    end_date TEXT,
    end_count INTEGER CHECK (end_count BETWEEN 2 AND 999),
    amount TEXT,
    anchor_date TEXT NOT NULL,
    merchant TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('Income', 'Expense'))
);

-- Which recurring transaction a transaction belongs to. excluded = 1 records that the user
-- unlinked it from that recurring transaction.
CREATE TABLE IF NOT EXISTS transaction_recurrence_members (
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    recurrence_id INTEGER NOT NULL
        REFERENCES transaction_recurrence(transaction_id) ON DELETE CASCADE,
    excluded INTEGER NOT NULL DEFAULT 0 CHECK (excluded IN (0, 1)),
    PRIMARY KEY (transaction_id, recurrence_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_recurring_membership
    ON transaction_recurrence_members (transaction_id) WHERE excluded = 0;

-- Transaction rules. position is 1..N across all rules and 1 runs first; conditions and
-- actions are canonical JSON.
CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    position INTEGER NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    conditions TEXT NOT NULL,
    actions TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- Which rule set which field of a transaction. detail is the tag for a tags row, else ''.
CREATE TABLE IF NOT EXISTS transaction_rule_effects (
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    rule_id INTEGER NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
    PRIMARY KEY (transaction_id, field, detail)
);
"""

# (name, color, group)
DEFAULT_CATEGORIES = (
    ("Groceries", "#5e9b4a", "Expenses"), ("Dining", "#e0742c", "Expenses"),
    ("Transport", "#3f7fb3", "Expenses"), ("Shopping", "#a35fb5", "Expenses"),
    ("Utilities", "#7a6a4f", "Expenses"), ("Entertainment", "#d1488b", "Expenses"),
    ("Health & Wellness", "#2f9e9a", "Expenses"), ("Travel", "#4b5fc4", "Expenses"),
    ("Mortgage/Rent", "#b5832d", "Expenses"), ("Gas", "#c8553d", "Expenses"),
    ("Medical", "#b8444f", "Expenses"), ("Miscellaneous", "#8a8f98", "Expenses"),
    ("Alcohol & Bars", "#8c3b5e", "Expenses"), ("Auto", "#5a6b7d", "Expenses"),
    ("Streaming", "#7e57c2", "Expenses"),
    ("Paycheck", "#2f6b2f", "Income"), ("Bonus", "#4f9a5a", "Income"),
    ("Stock Plan", "#1f7a6d", "Income"),
)


class UnknownCategoryError(ValueError):
    """The category is not in the category list."""


class DuplicateCategoryError(ValueError):
    """A category with the same name, ignoring case, already exists."""


class SplitAmountError(ValueError):
    """The amounts of a split's parts do not add up to the transaction's amount."""


class RecurrenceUnlinkError(ValueError):
    """The transaction is not a member of a recurring transaction, or is the one holding the rule."""


class UserExistsError(ValueError):
    """There is already a user."""


@dataclass(frozen=True)
class User:
    user_id: str
    first_name: str
    imap_user: str
    imap_password: str = field(repr=False)  # encrypted
    pending_folder: str
    processed_folder: str
    failed_folder: str


def get_user(conn: sqlite3.Connection) -> User | None:
    row = conn.execute(f"SELECT user_id, {', '.join(_USER_FIELDS)} FROM users").fetchone()
    return None if row is None else User(*row)


def create_user(conn: sqlite3.Connection, fields: Mapping[str, str]) -> User:
    """Add the user and give them every row already stored, such as the default categories.

    The caller's transaction makes both happen or neither.
    """
    user = User(user_id=str(uuid.uuid4()), **{name: fields[name] for name in _USER_FIELDS})
    columns = ("user_id", *_USER_FIELDS)
    try:
        conn.execute(
            f"INSERT INTO users ({', '.join(columns)})"
            f" VALUES ({', '.join('?' * len(columns))})",
            [getattr(user, name) for name in columns])
    except sqlite3.IntegrityError as exc:
        raise UserExistsError("a user already exists") from exc
    for table in _OWNED_TABLES:
        conn.execute(f"UPDATE {table} SET user_id = ? WHERE user_id IS NULL", (user.user_id,))
    return user


def update_user(conn: sqlite3.Connection, changes: Mapping[str, str]) -> None:
    names = [name for name in _USER_FIELDS if name in changes]
    if names:
        conn.execute(
            f"UPDATE users SET {', '.join(f'{name} = ?' for name in names)}",
            [changes[name] for name in names])


# Edits that are not columns: ``recurrence`` and ``recurring_transaction_id`` (only ever null,
# to unlink) are applied after the columns.
_OTHER_EDITS = frozenset({"tags", "reviewed", "recurrence", "recurring_transaction_id"})

# Transaction columns a client may edit directly. merchant, amount and transaction_date
# override the originals. ``tags`` and ``reviewed`` are also editable but are not columns.
EDITABLE_COLUMNS = frozenset(
    {"merchant", "amount", "category", "transaction_type", "notes", "transaction_date"})

# The merchant, amount and date a client sees: the edit if there is one, else the original.
# Stored timestamps are UTC ISO 8601, so the first 10 characters are the UTC date.
_MERCHANT = "COALESCE(merchant, original_merchant)"
_AMOUNT = "COALESCE(amount, original_amount)"
_DATE = "COALESCE(transaction_date, substr(transaction_timestamp, 1, 10))"
# A split group only shows while at least two active transactions share it, so a transaction
# whose other parts were deleted (for example by undoing a split) no longer counts as split.
_SPLIT_GROUP = (
    "CASE WHEN (SELECT COUNT(*) FROM transactions AS s WHERE s.deleted_at IS NULL"
    " AND s.split_group_id = transactions.split_group_id) > 1 THEN split_group_id END")


def connect(path: str) -> sqlite3.Connection:
    """Open the database, enable foreign keys and create missing tables.

    The caller must close the connection (e.g. with ``contextlib.closing``).
    """
    conn = sqlite3.connect(path)
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        # SQLite's own lower() and LIKE only ignore case for ASCII.
        conn.create_function("casefold", 1, _casefold, deterministic=True)
        conn.executescript(SCHEMA)
        _upgrade(conn)
        _create_owner_triggers(conn)
        _migrate_original_defaults(conn)
        _seed_categories(conn)
    except BaseException:
        conn.close()
        raise
    return conn


def _casefold(value: str | None) -> str | None:
    return None if value is None else value.casefold()


def _upgrade(conn: sqlite3.Connection) -> None:
    """Bring a database created by an earlier version up to the current schema."""
    columns = {row[1] for row in conn.execute("PRAGMA table_info(transactions)")}
    if "account" in columns and "original_account_name" not in columns:
        conn.execute("ALTER TABLE transactions RENAME COLUMN account TO original_account_name")
    for column in ("deleted_at", "merchant", "amount", "friendly_account_name",
                   "reviewed_at", "notes", "transaction_date", "split_group_id", "user_id"):
        if column not in columns:
            conn.execute(f"ALTER TABLE transactions ADD COLUMN {column} TEXT")
    if "pinned_fields" not in columns:
        _add_pinned_fields(conn)
    _allow_missing_source_email(conn)
    category_columns = {row[1] for row in conn.execute("PRAGMA table_info(categories)")}
    if "category_group" not in category_columns:
        conn.execute(f"ALTER TABLE categories ADD COLUMN {_CATEGORY_GROUP_DEFINITION}")
    for table in _OWNED_TABLES:
        if "user_id" not in {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN user_id TEXT REFERENCES users(user_id)")


def _create_owner_triggers(conn: sqlite3.Connection) -> None:
    """Give each new row to the user. Runs after ``_upgrade``: a table rebuild drops triggers."""
    for table in _OWNED_TABLES:
        conn.execute(
            f"CREATE TRIGGER IF NOT EXISTS {table}_owner AFTER INSERT ON {table}"
            " WHEN NEW.user_id IS NULL BEGIN"
            f" UPDATE {table} SET user_id = (SELECT user_id FROM users) WHERE rowid = NEW.rowid;"
            " END")


# Every value an older database holds in these was entered by the user, because parsed emails
# never carry them, so seeding treats each as set by hand. Order is ``PINNABLE_FIELDS``.
_SEED_PINS = (
    ("merchant", "merchant IS NOT NULL"), ("category", "category IS NOT NULL"),
    ("transaction_type", "transaction_type IS NOT NULL"), ("notes", "notes IS NOT NULL"),
    ("tags", "EXISTS (SELECT 1 FROM transaction_tags WHERE transaction_id = transactions.id)"),
    ("reviewed", "reviewed_at IS NOT NULL"))


def _add_pinned_fields(conn: sqlite3.Connection) -> None:
    """Add ``pinned_fields`` and, in the same step, pin what the user already edited.

    Without the seeding the first rule run would overwrite edits made before rules existed.
    One transaction, so a failure never leaves the column unseeded and it is never seeded twice.
    """
    conn.commit()
    conn.execute("BEGIN IMMEDIATE")
    try:
        # Another connection may have added the column while this one waited for the lock.
        if "pinned_fields" not in {row[1] for row in conn.execute("PRAGMA table_info(transactions)")}:
            conn.execute("ALTER TABLE transactions ADD COLUMN pinned_fields TEXT")
            joined = " || ".join(f"CASE WHEN {test} THEN '{field},' ELSE '' END"
                                 for field, test in _SEED_PINS)
            conn.execute(
                f"UPDATE transactions SET pinned_fields = NULLIF(rtrim({joined}, ','), '')")
        conn.execute("COMMIT")
    except BaseException:
        with suppress(sqlite3.OperationalError):
            conn.execute("ROLLBACK")
        raise


def _source_email_required(conn: sqlite3.Connection) -> bool:
    return any(row[1] == "source_email_id" and row[3]
               for row in conn.execute("PRAGMA table_info(transactions)"))


def _allow_missing_source_email(conn: sqlite3.Connection) -> None:
    """Rebuild ``transactions`` if it still requires a source email ID.

    SQLite cannot drop NOT NULL in place, so this follows its documented rebuild: copy into a
    new table, drop the old one and rename. Foreign keys must be off meanwhile, because
    dropping ``transactions`` would otherwise cascade-delete every row of ``transaction_tags``.
    The rebuild is one transaction, so a failure leaves the old table untouched.
    """
    if not _source_email_required(conn):
        return
    conn.commit()
    # A no-op inside a transaction, so it has to come before BEGIN.
    conn.execute("PRAGMA foreign_keys = OFF")
    try:
        conn.execute("BEGIN IMMEDIATE")
        try:
            # Another connection may have rebuilt the table while this one waited for the lock.
            if _source_email_required(conn):
                names = ", ".join(_TRANSACTION_COLUMNS)
                conn.execute(f"CREATE TABLE transactions_new {_TRANSACTIONS_DEFINITION}")
                conn.execute(
                    f"INSERT INTO transactions_new ({names}) SELECT {names} FROM transactions")
                conn.execute("DROP TABLE transactions")
                conn.execute("ALTER TABLE transactions_new RENAME TO transactions")
                if conn.execute("PRAGMA foreign_key_check").fetchall():
                    raise sqlite3.IntegrityError("rebuilding transactions broke a foreign key")
            conn.execute("COMMIT")
        except BaseException:
            # SQLite may already have rolled back (for example after a full disk).
            with suppress(sqlite3.OperationalError):
                conn.execute("ROLLBACK")
            raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


_ORIGINAL_DEFAULTS_MIGRATION = "original-defaults"
# The original default categories that were renamed, and the ones dropped with no replacement.
_RENAMED_DEFAULTS = (
    ("Bills & Utilities", "Utilities"), ("Health", "Health & Wellness"),
    ("Home", "Mortgage/Rent"))
_RETIRED_DEFAULTS = ("Income", "Transfer")


def _migrate_original_defaults(conn: sqlite3.Connection) -> None:
    """Once per database, carry the original default categories over to the current ones.

    A renamed default keeps its color and group and its transactions follow it; if the new
    name already exists the old one is merged into it. A retired default is removed and its
    transactions are left uncategorized. Names are matched ignoring case, and deleted
    transactions follow too. The changes and the record that they were made are one database
    transaction, so a failure leaves the database as it was and the migration is tried again.
    """
    if conn.execute("SELECT 1 FROM category_migrations WHERE id = ?",
                    (_ORIGINAL_DEFAULTS_MIGRATION,)).fetchone():
        return
    with conn:
        for old, new in _RENAMED_DEFAULTS:
            existing = conn.execute(
                "SELECT name FROM categories WHERE casefold(name) = casefold(?)", (new,)).fetchone()
            row = conn.execute(
                "SELECT name FROM categories WHERE casefold(name) = casefold(?)", (old,)).fetchone()
            target = existing[0] if existing else new
            if row and existing:
                conn.execute("DELETE FROM categories WHERE name = ?", (row[0],))
            elif row:
                conn.execute("UPDATE categories SET name = ? WHERE name = ?", (new, row[0]))
            conn.execute("UPDATE transactions SET category = ? WHERE casefold(category) = casefold(?)",
                         (target, old))
        for old in _RETIRED_DEFAULTS:
            conn.execute("DELETE FROM categories WHERE casefold(name) = casefold(?)", (old,))
            conn.execute("UPDATE transactions SET category = NULL"
                         " WHERE casefold(category) = casefold(?)", (old,))
        conn.execute("INSERT INTO category_migrations (id) VALUES (?)",
                     (_ORIGINAL_DEFAULTS_MIGRATION,))


def _seed_categories(conn: sqlite3.Connection) -> None:
    """Give the database each default category once, and every category in use.

    A default is added only if this database has not been given it before, so one the user
    deleted or renamed does not come back. A category already present is never changed, so
    this is safe on every open. Categories used by a transaction but missing go in Expenses.
    """
    for name, color, group in DEFAULT_CATEGORIES:
        if conn.execute(
            "SELECT 1 FROM category_defaults_seeded WHERE name = ?", (name,)
        ).fetchone():
            continue
        conn.execute("INSERT OR IGNORE INTO categories (name, color, category_group)"
                     " VALUES (?, ?, ?)", (name, color, group))
        conn.execute("INSERT OR IGNORE INTO category_defaults_seeded (name) VALUES (?)", (name,))
    conn.execute(
        "INSERT OR IGNORE INTO categories (name) SELECT category FROM transactions"
        " WHERE category IS NOT NULL AND trim(category) != '' GROUP BY category"
        " ORDER BY category")
    conn.commit()


def save_transaction(conn: sqlite3.Connection, t: Transaction, source_email_id: str) -> None:
    """Store a transaction; one already stored for the same email is left unchanged."""
    if not source_email_id:
        raise ValueError("a parsed transaction needs a source email id")
    cursor = conn.execute(
        "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
        " original_account_name, transaction_timestamp) VALUES (?, ?, ?, ?, ?)"
        " ON CONFLICT (source_email_id) DO NOTHING",
        (source_email_id, t.merchant, str(t.amount), t.account, t.timestamp),
    )
    if cursor.rowcount and cursor.lastrowid is not None:
        _relink(conn, [cursor.lastrowid])
        apply_rules(conn, [cursor.lastrowid])


def save_position_summary(conn: sqlite3.Connection, s: PositionSummary) -> None:
    """Store each position, replacing one with the same account, ticker and date."""
    conn.executemany(
        "INSERT INTO investment_positions (ticker, quantity, price, value, account,"
        " account_type, snapshot_date) VALUES (?, ?, ?, ?, ?, ?, ?)"
        " ON CONFLICT (account, ticker, snapshot_date) DO UPDATE SET"
        " quantity = excluded.quantity, price = excluded.price, value = excluded.value,"
        " account_type = excluded.account_type",
        [(p.ticker, str(p.quantity), str(p.price), str(p.value), p.account,
          p.account_type, p.snapshot_date) for p in s.positions],
    )


def list_positions(
    conn: sqlite3.Connection, *, start_date: date | None = None, end_date: date | None = None
) -> list[dict]:
    """Positions ordered by account, snapshot date and ticker.

    With neither date, only each account's newest snapshot is listed. With either
    date, every snapshot whose UTC day is within the inclusive range is listed.
    """
    conditions: list[str] = []
    params: list[str] = []
    # Stored snapshot dates are UTC ISO 8601, so the first 10 characters are the UTC day.
    for operator, day in ((">=", start_date), ("<=", end_date)):
        if day is not None:
            conditions.append(f"substr(snapshot_date, 1, 10) {operator} ?")
            params.append(day.isoformat())
    if not conditions:
        conditions.append(
            "snapshot_date = (SELECT MAX(snapshot_date) FROM investment_positions AS latest"
            " WHERE latest.account = investment_positions.account)")
    keys = ("ticker", "quantity", "price", "value", "account", "account_type", "snapshot_date")
    columns = [f"investment_positions.{key}" for key in keys]
    rows = conn.execute(
        f"SELECT {', '.join(columns)}, investment_accounts.friendly_name"
        " FROM investment_positions LEFT JOIN investment_accounts"
        " ON investment_accounts.account = investment_positions.account"
        f" WHERE {' AND '.join(conditions)}"
        " ORDER BY investment_positions.account, snapshot_date, ticker",
        params,
    ).fetchall()
    return [dict(zip((*keys, "account_friendly_name"), row)) for row in rows]


def set_account_friendly_name(conn: sqlite3.Connection, account: str, name: str | None) -> bool:
    """Set an account's friendly name, or clear it when ``name`` is None or blank.

    Returns False, changing nothing, when no position is stored for the account.
    """
    if conn.execute(
        "SELECT 1 FROM investment_positions WHERE account = ? LIMIT 1", (account,)
    ).fetchone() is None:
        return False
    name = (name or "").strip()
    if name:
        conn.execute(
            "INSERT INTO investment_accounts (account, friendly_name) VALUES (?, ?)"
            " ON CONFLICT (account) DO UPDATE SET friendly_name = excluded.friendly_name",
            (account, name),
        )
    else:
        conn.execute("DELETE FROM investment_accounts WHERE account = ?", (account,))
    return True


def soft_delete_transactions(conn: sqlite3.Connection, ids: list[int]) -> list[int]:
    """Mark active transactions deleted; return the ids actually deleted.

    Missing and already deleted ids are skipped. Duplicates are handled once.
    """
    now = datetime.now(UTC).isoformat()
    deleted = []
    for transaction_id in dict.fromkeys(ids):
        cursor = conn.execute(
            "UPDATE transactions SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL",
            (now, transaction_id),
        )
        if cursor.rowcount:
            deleted.append(transaction_id)
    return deleted


def resolve_category(conn: sqlite3.Connection, name: str) -> str:
    """The category list's own spelling of ``name``, ignoring case.

    Raises ``UnknownCategoryError`` when no category matches.
    """
    row = conn.execute(
        "SELECT name FROM categories WHERE casefold(name) = casefold(?)", (name,)).fetchone()
    if row is None:
        raise UnknownCategoryError(name)
    return row[0]


def update_transaction(
    conn: sqlite3.Connection, transaction_id: int, changes: Mapping[str, object], *,
    pin: bool = True,
) -> dict | None:
    """Apply ``changes`` to an active transaction and return it, or None if there is none.

    Keys are ``EDITABLE_COLUMNS``, ``tags`` and ``reviewed``. A None column value clears or
    reverts it, ``tags`` replaces all of the transaction's tags, and ``reviewed`` marks the
    transaction reviewed (now) or needing review. Absent keys are left unchanged. A category
    is stored with the category list's spelling; ``UnknownCategoryError`` is raised, before
    anything is changed, when it is not in the list.
    """
    if unknown := changes.keys() - EDITABLE_COLUMNS - _OTHER_EDITS:
        raise ValueError(f"columns cannot be edited: {', '.join(sorted(unknown))}")
    columns = {name: value for name, value in changes.items() if name not in _OTHER_EDITS}
    if columns.get("category") is not None:
        columns["category"] = resolve_category(conn, cast("str", columns["category"]))
    if "reviewed" in changes:
        columns["reviewed_at"] = datetime.now(UTC).isoformat() if changes["reviewed"] else None
    if "recurring_transaction_id" in changes:
        active = conn.execute(
            "SELECT 1 FROM transactions WHERE id = ? AND deleted_at IS NULL", (transaction_id,))
        if active.fetchone() is None:
            return None
        _require_unlinkable(conn, transaction_id)
    edited = _hand_edits(conn, transaction_id, changes, columns) if pin else []
    # With no column changes, a no-op assignment still tells whether the row is active.
    assignments = ", ".join(f"{name} = ?" for name in columns) or "id = id"
    cursor = conn.execute(
        f"UPDATE transactions SET {assignments} WHERE id = ? AND deleted_at IS NULL",
        (*columns.values(), transaction_id),
    )
    if not cursor.rowcount:
        return None
    if edited:
        _pin(conn, transaction_id, edited)
    if columns.keys() & {"merchant", "amount", "transaction_type"}:
        _relink(conn, [transaction_id])
    if "tags" in changes:
        _replace_tags(conn, transaction_id, cast("Iterable[str]", changes["tags"]))
    if "recurrence" in changes:
        if changes["recurrence"] is None:
            clear_recurrence(conn, transaction_id)
        else:
            set_recurrence(conn, transaction_id, cast("Mapping[str, object]", changes["recurrence"]))
    if "recurring_transaction_id" in changes:
        unlink_recurring(conn, transaction_id)
    [item] = _select_transactions(conn, ["id = ?"], [transaction_id])
    return item


def _parse_pins(text: str | None) -> list[str]:
    return text.split(",") if text else []


def _hand_edits(
    conn: sqlite3.Connection, transaction_id: int, changes: Mapping[str, object],
    columns: Mapping[str, object],
) -> list[str]:
    """The rule-settable fields that ``changes`` would change on an active transaction.

    Setting a field to the value it has is not an edit. Nothing for an unknown or deleted id.
    """
    row = conn.execute(
        "SELECT merchant, category, transaction_type, notes, reviewed_at IS NOT NULL"
        " FROM transactions WHERE id = ? AND deleted_at IS NULL", (transaction_id,)).fetchone()
    if row is None:
        return []
    current = dict(zip(("merchant", "category", "transaction_type", "notes"), row[:4], strict=True))
    edited = [field for field in current if field in columns and columns[field] != current[field]]
    if "tags" in changes:
        tags = {tag for (tag,) in conn.execute(
            "SELECT tag FROM transaction_tags WHERE transaction_id = ?", (transaction_id,))}
        if tags != set(cast("Iterable[str]", changes["tags"])):
            edited.append("tags")
    if "reviewed" in changes and bool(changes["reviewed"]) != bool(row[4]):
        edited.append("reviewed")
    return edited


def _pin(conn: sqlite3.Connection, transaction_id: int, fields: list[str]) -> None:
    """Record ``fields`` as set by hand and forget which rules set them."""
    (text,) = conn.execute(
        "SELECT pinned_fields FROM transactions WHERE id = ?", (transaction_id,)).fetchone()
    pins = {*_parse_pins(text), *fields}
    conn.execute(
        "UPDATE transactions SET pinned_fields = ? WHERE id = ?",
        (",".join(f for f in PINNABLE_FIELDS if f in pins), transaction_id))
    conn.execute(
        f"DELETE FROM transaction_rule_effects WHERE transaction_id = ?"
        f" AND field IN ({', '.join('?' * len(fields))})", (transaction_id, *fields))


def _replace_tags(conn: sqlite3.Connection, transaction_id: int, tags: Iterable[str]) -> None:
    conn.execute("DELETE FROM transaction_tags WHERE transaction_id = ?", (transaction_id,))
    conn.executemany(
        "INSERT INTO transaction_tags (transaction_id, tag) VALUES (?, ?)",
        [(transaction_id, tag) for tag in dict.fromkeys(tags)],
    )


def create_transaction(
    conn: sqlite3.Connection,
    *,
    merchant: str,
    amount: str,
    transaction_type: str,
    transaction_date: str,
    account: str,
    category: str | None = None,
    tags: Iterable[str] = (),
    notes: str | None = None,
) -> dict:
    """Store a transaction made by hand and return it.

    It has no source email, needs review, and is timestamped midnight UTC on
    ``transaction_date``. ``UnknownCategoryError`` is raised when the category is not in the list.
    The category, notes and tags, if given, are the user's own and so are pinned; rules then
    apply to the rest.
    """
    if category is not None:
        category = resolve_category(conn, category)
    tags = list(dict.fromkeys(tags))
    pins = {*(["category"] if category is not None else []),
            *(["notes"] if notes is not None else []), *(["tags"] if tags else [])}
    cursor = conn.execute(
        "INSERT INTO transactions (original_merchant, original_amount, original_account_name,"
        " transaction_timestamp, category, transaction_type, notes, pinned_fields)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (merchant, amount, account, f"{transaction_date}T00:00:00+00:00", category,
         transaction_type, notes, ",".join(f for f in PINNABLE_FIELDS if f in pins) or None),
    )
    transaction_id = cursor.lastrowid
    assert transaction_id is not None
    _replace_tags(conn, transaction_id, tags)
    _relink(conn, [transaction_id])
    apply_rules(conn, [transaction_id])
    [item] = _select_transactions(conn, ["id = ?"], [transaction_id])
    return item


def split_transaction(
    conn: sqlite3.Connection, transaction_id: int, parts: Sequence[Mapping[str, object]], *,
    pin: bool = True,
) -> list[dict] | None:
    """Split an active transaction into ``parts`` and return them in order, or None if none.

    Each part has ``merchant``, ``amount``, ``transaction_type``, ``transaction_date``, and
    optionally ``category``, ``tags`` and ``notes``. The first part is applied to the existing
    transaction, which keeps its source email and account; every other part is stored as a new
    transaction on the same account that needs review. All parts share a new split group.
    ``SplitAmountError`` is raised when the amounts do not add up to the transaction's amount,
    and ``UnknownCategoryError`` when a category is not in the list. Both are raised before
    anything is changed; the caller commits, so a later failure rolls everything back. With
    ``pin`` (a user's split) the first part's fields count as set by hand; a rule's split
    passes ``pin=False``.
    """
    row = conn.execute(
        f"SELECT {_AMOUNT}, original_account_name, friendly_account_name FROM transactions"
        " WHERE id = ? AND deleted_at IS NULL", (transaction_id,)).fetchone()
    if row is None:
        return None
    amount, account, friendly = row
    if sum(Decimal(cast("str", p["amount"])) for p in parts) != Decimal(amount):
        raise SplitAmountError(amount)
    categories = [None if p.get("category") is None else resolve_category(
        conn, cast("str", p["category"])) for p in parts]
    group = str(uuid.uuid4())
    first, *rest = parts
    update_transaction(conn, transaction_id, {
        "merchant": first["merchant"], "amount": first["amount"],
        "transaction_type": first["transaction_type"],
        "transaction_date": first["transaction_date"], "category": categories[0],
        "notes": first.get("notes"), "tags": first.get("tags", ())}, pin=pin)
    conn.execute("UPDATE transactions SET split_group_id = ? WHERE id = ?", (group, transaction_id))
    ids = [transaction_id]
    for part, category in zip(rest, categories[1:], strict=True):
        cursor = conn.execute(
            "INSERT INTO transactions (original_merchant, original_amount, original_account_name,"
            " friendly_account_name, transaction_timestamp, category, transaction_type, notes,"
            " split_group_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (part["merchant"], part["amount"], account, friendly,
             f"{part['transaction_date']}T00:00:00+00:00", category, part["transaction_type"],
             part.get("notes"), group))
        new_id = cursor.lastrowid
        assert new_id is not None
        _replace_tags(conn, new_id, cast("Iterable[str]", part.get("tags", ())))
        ids.append(new_id)
    _relink(conn, ids[1:])
    return _select_transactions(conn, [f"id IN ({', '.join('?' * len(ids))})"], ids)


def restore_transactions(conn: sqlite3.Connection, ids: list[int]) -> list[int]:
    """Make deleted transactions active again; return the ids actually restored.

    Missing and active ids are skipped. Duplicates are handled once.
    """
    restored = []
    for transaction_id in dict.fromkeys(ids):
        cursor = conn.execute(
            "UPDATE transactions SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL",
            (transaction_id,),
        )
        if cursor.rowcount:
            restored.append(transaction_id)
    if restored:
        _relink(conn)
        apply_rules(conn, restored)
    return restored


def list_categories(conn: sqlite3.Connection) -> list[dict]:
    """Every category, ordered by name ignoring case.

    Each has its color (None when unset), its group and the number of active transactions in it.
    """
    counts: dict[str, int] = {}
    for category, count in conn.execute(
        "SELECT category, COUNT(*) FROM transactions"
        " WHERE deleted_at IS NULL AND category IS NOT NULL GROUP BY category"
    ):
        key = category.casefold()
        counts[key] = counts.get(key, 0) + count
    rows = conn.execute("SELECT name, color, category_group FROM categories").fetchall()
    rows.sort(key=lambda row: (row[0].casefold(), row[0]))
    return [{"name": name, "color": color, "group": group,
             "transaction_count": counts.get(name.casefold(), 0)} for name, color, group in rows]


def _category_item(conn: sqlite3.Connection, name: str) -> dict:
    return next(item for item in list_categories(conn) if item["name"] == name)


def create_category(
    conn: sqlite3.Connection, name: str, color: str | None, group: str
) -> dict:
    """Add a category; ``DuplicateCategoryError`` if one exists with the same name ignoring case.

    The name is unique across both groups.
    """
    if group not in CATEGORY_GROUPS:
        raise ValueError(f"unknown category group: {group}")
    if conn.execute(
        "SELECT 1 FROM categories WHERE casefold(name) = casefold(?)", (name,)
    ).fetchone():
        raise DuplicateCategoryError(name)
    conn.execute("INSERT INTO categories (name, color, category_group) VALUES (?, ?, ?)",
                 (name, color, group))
    return {"name": name, "color": color, "group": group, "transaction_count": 0}


def update_category(conn: sqlite3.Connection, name: str, changes: Mapping[str, object]) -> dict:
    """Change a category's ``name`` and/or ``color`` and return it.

    Renaming sets the category of every transaction that has it, deleted ones too, to the new
    name. The category row and the transactions change together, so the caller's transaction
    (``with conn:``) either keeps both or neither. The group cannot change.
    ``UnknownCategoryError`` if there is no such category; ``DuplicateCategoryError`` if the new
    name belongs to a different category (changing only the case of its own name is fine).
    """
    current = resolve_category(conn, name)
    new_name = cast("str", changes["name"]) if "name" in changes else current
    if new_name.casefold() != current.casefold() and conn.execute(
        "SELECT 1 FROM categories WHERE casefold(name) = casefold(?)", (new_name,)
    ).fetchone():
        raise DuplicateCategoryError(new_name)
    if "color" in changes:
        conn.execute("UPDATE categories SET color = ? WHERE name = ?", (changes["color"], current))
    if new_name != current:
        conn.execute("UPDATE categories SET name = ? WHERE name = ?", (new_name, current))
        conn.execute("UPDATE transactions SET category = ? WHERE casefold(category) = casefold(?)",
                     (new_name, current))
        _rewrite_rule_categories(conn, current, new_name)
    return _category_item(conn, new_name)


def delete_category(conn: sqlite3.Connection, name: str) -> None:
    """Remove a category and uncategorize every transaction that has it, deleted ones too.

    ``UnknownCategoryError`` if there is no such category. Like ``update_category``, it relies on
    the caller's transaction to keep the two changes together.
    """
    current = resolve_category(conn, name)
    conn.execute(
        "DELETE FROM transaction_rule_effects WHERE field = 'category' AND transaction_id IN"
        " (SELECT id FROM transactions WHERE casefold(category) = casefold(?))", (current,))
    conn.execute("UPDATE transactions SET category = NULL WHERE casefold(category) = casefold(?)",
                 (current,))
    conn.execute("DELETE FROM categories WHERE name = ?", (current,))
    _rewrite_rule_categories(conn, current, None)


def _rewrite_rule_categories(conn: sqlite3.Connection, old: str, new: str | None) -> None:
    """Make every rule that names category ``old`` name ``new`` instead, or none if ``None``.

    A deleted category drops a field action's category and empties a split part's. A rule that
    is left with no field action at all is disabled but kept, so the user can fix it.
    """
    def names(category: object) -> bool:
        return isinstance(category, str) and category.casefold() == old.casefold()

    for rule_id, text, enabled in conn.execute("SELECT id, actions, enabled FROM rules").fetchall():
        actions = json.loads(text)
        if "fields" in actions:
            if not names(actions["fields"].get("category")):
                continue
            if new is None:
                del actions["fields"]["category"]
                enabled = enabled and bool(actions["fields"])
            else:
                actions["fields"]["category"] = new
        else:
            hits = [part for part in actions["split"] if names(part.get("category"))]
            for part in hits:
                part["category"] = new
            if not hits:
                continue
        conn.execute("UPDATE rules SET actions = ?, enabled = ? WHERE id = ?",
                     (_rule_json(actions), int(enabled), rule_id))


def _rule_json(value: object) -> str:
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False)


def list_transactions(
    conn: sqlite3.Connection,
    deleted: bool,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    merchants: Sequence[str] | None = None,
    categories: Sequence[str] | None = None,
    original_account_names: Sequence[str] | None = None,
    tags: Sequence[str] | None = None,
    transaction_types: Sequence[str] | None = None,
) -> list[dict]:
    """Active (or, with ``deleted``, soft-deleted) transactions ordered by id, with tags.

    A transaction must satisfy every filter given, and satisfies a list filter
    when it matches any of its values. Text matching ignores case. ``merchants``
    match part of the merchant; the other text filters match the whole value.
    Dates are inclusive and bound the transaction's date: the edited date if it
    has one, otherwise the UTC day of its timestamp.
    """
    conditions = ["deleted_at IS NOT NULL" if deleted else "deleted_at IS NULL"]
    params: list[str] = []

    def any_of(condition: str, values: Sequence[str] | None) -> None:
        if values:
            conditions.append(f"({' OR '.join([condition] * len(values))})")
            params.extend(values)

    for operator, day in ((">=", start_date), ("<=", end_date)):
        if day is not None:
            conditions.append(f"{_DATE} {operator} ?")
            params.append(day.isoformat())
    # instr rather than LIKE, so that % and _ are matched literally.
    any_of(f"instr(casefold({_MERCHANT}), casefold(?)) > 0", merchants)
    any_of("casefold(category) = casefold(?)", categories)
    any_of("casefold(original_account_name) = casefold(?)", original_account_names)
    any_of("EXISTS (SELECT 1 FROM transaction_tags WHERE transaction_id = transactions.id"
           " AND casefold(tag) = casefold(?))", tags)
    any_of("transaction_type = ?", transaction_types)
    return _select_transactions(conn, conditions, params)


def _select_transactions(
    conn: sqlite3.Connection, conditions: list[str], params: Sequence[object]
) -> list[dict]:
    """Transactions meeting all ``conditions`` (SQL fragments, never client text)."""
    rows = conn.execute(
        f"SELECT id, original_merchant, original_amount, {_MERCHANT}, {_AMOUNT},"
        " original_account_name, friendly_account_name, transaction_timestamp,"
        f" {_DATE}, category, transaction_type, notes, reviewed_at IS NOT NULL,"
        f" source_email_id IS NULL, deleted_at, {_SPLIT_GROUP}, pinned_fields FROM transactions"
        f" WHERE {' AND '.join(conditions)} ORDER BY id",
        params,
    ).fetchall()
    tags: dict[int, list[str]] = {}
    for transaction_id, tag in conn.execute(
        "SELECT transaction_id, tag FROM transaction_tags ORDER BY tag"
    ):
        tags.setdefault(transaction_id, []).append(tag)
    keys = ("id", "original_merchant", "original_amount", "merchant", "amount",
            "original_account_name", "friendly_account_name", "transaction_timestamp",
            "transaction_date", "category", "transaction_type", "notes", "reviewed", "manual",
            "deleted_at", "split_group_id", "pinned_fields")
    applied: dict[int, dict[int, dict]] = {}
    for transaction_id, rule_id, rule_name, name in conn.execute(
        "SELECT e.transaction_id, r.id, r.name, e.field FROM transaction_rule_effects AS e"
        " JOIN rules AS r ON r.id = e.rule_id ORDER BY r.position"
    ):
        entry = applied.setdefault(transaction_id, {}).setdefault(
            rule_id, {"id": rule_id, "name": rule_name, "fields": []})
        if name not in entry["fields"]:
            entry["fields"].append(name)
    rules = _rule_items(conn)
    membership = {
        transaction_id: holder_id for transaction_id, holder_id in conn.execute(
            "SELECT m.transaction_id, m.recurrence_id FROM transaction_recurrence_members AS m"
            " JOIN transactions AS h ON h.id = m.recurrence_id"
            " WHERE m.excluded = 0 AND h.deleted_at IS NULL")
    }
    items = [dict(zip(keys, row), tags=tags.get(row[0], [])) for row in rows]
    for item in items:
        item["reviewed"] = bool(item["reviewed"])
        item["manual"] = bool(item["manual"])
        item["recurrence"] = rules.get(item["id"])
        item["recurring_transaction_id"] = membership.get(item["id"])
        item["pinned_fields"] = _parse_pins(cast("str | None", item["pinned_fields"]))
        item["applied_rules"] = [
            {**entry, "fields": sorted(entry["fields"], key=_EFFECT_FIELDS.index)}
            for entry in applied.get(item["id"], {}).values()]
    return items


# ---- recurring transactions ----

_IS_MEMBER = (
    "id IN (SELECT transaction_id FROM transaction_recurrence_members WHERE excluded = 0)")

_RULE_COLUMNS = (
    "frequency", "interval_every", "interval_unit", "nth", "weekday", "end_type", "end_date",
    "end_count", "amount")


def _rule_item(row: Sequence[object]) -> dict:
    """A stored rule row (transaction_id, the rule columns, anchor_date) as the API shows it."""
    _, frequency, every, unit, nth, weekday, end_type, end_date, end_count, amount, anchor = row
    end: dict[str, object] = {"type": end_type}
    if end_type == "on_date":
        end["date"] = end_date
    elif end_type == "after_count":
        end["count"] = end_count
    return {
        "frequency": frequency,
        "interval": {"every": every, "unit": unit} if every is not None else None,
        "nth_weekday": (
            {"nth": nth, "weekday": recurrence.WEEKDAYS[cast("int", weekday)]}
            if nth is not None else None),
        "end": end,
        "amount": amount,
        "anchor_date": anchor,
    }


def _rule_items(conn: sqlite3.Connection) -> dict[int, dict]:
    """Every stored rule as the API shows it, by the id of the transaction holding it."""
    rows = conn.execute(
        f"SELECT transaction_id, {', '.join(_RULE_COLUMNS)}, anchor_date"
        " FROM transaction_recurrence")
    return {row[0]: _rule_item(row) for row in rows}


def set_recurrence(
    conn: sqlite3.Connection, transaction_id: int, rule: Mapping[str, object]
) -> bool:
    """Make an active transaction recurring under ``rule``, replacing any rule it has.

    ``rule`` has the ``_RULE_COLUMNS`` keys. The rule starts on the transaction's date, and
    matches transactions with its merchant and direction (and amount, if the rule has one),
    as they are now. Every matching transaction becomes a member. Returns False when there is
    no such active transaction.
    """
    row = conn.execute(
        f"SELECT {_MERCHANT}, {_AMOUNT}, transaction_type, {_DATE} FROM transactions"
        " WHERE id = ? AND deleted_at IS NULL", (transaction_id,)).fetchone()
    if row is None:
        return False
    merchant, amount, transaction_type, day = row
    values = {
        **{column: rule.get(column) for column in _RULE_COLUMNS}, "anchor_date": day,
        "merchant": merchant, "direction": recurrence.direction_of(transaction_type, amount),
    }
    names = ", ".join(values)
    updates = ", ".join(f"{name} = excluded.{name}" for name in values)
    conn.execute(
        f"INSERT INTO transaction_recurrence (transaction_id, {names})"
        f" VALUES (?, {', '.join('?' * len(values))})"
        f" ON CONFLICT (transaction_id) DO UPDATE SET {updates}",
        (transaction_id, *values.values()),
    )
    _relink(conn)
    return True


def clear_recurrence(conn: sqlite3.Connection, transaction_id: int) -> None:
    """Remove a transaction's rule, and with it every membership and unlink of that rule."""
    if conn.execute(
        "DELETE FROM transaction_recurrence WHERE transaction_id = ?", (transaction_id,)
    ).rowcount:
        _relink(conn)


def _require_unlinkable(conn: sqlite3.Connection, transaction_id: int) -> None:
    row = conn.execute(
        "SELECT m.recurrence_id FROM transaction_recurrence_members AS m"
        " JOIN transactions AS h ON h.id = m.recurrence_id"
        " WHERE m.transaction_id = ? AND m.excluded = 0 AND h.deleted_at IS NULL",
        (transaction_id,)).fetchone()
    if row is None:
        raise RecurrenceUnlinkError("it is not part of a recurring transaction")
    if row[0] == transaction_id:
        raise RecurrenceUnlinkError("it holds the rule; clear the recurrence instead")


def unlink_recurring(conn: sqlite3.Connection, transaction_id: int) -> None:
    """Unlink a member from its recurring transaction for good.

    It may still join a different recurring transaction that it matches.
    ``RecurrenceUnlinkError`` is raised for a transaction that is not a member or holds the rule.
    """
    _require_unlinkable(conn, transaction_id)
    conn.execute(
        "UPDATE transaction_recurrence_members SET excluded = 1"
        " WHERE transaction_id = ? AND excluded = 0", (transaction_id,))
    _relink(conn, [transaction_id])


def _relink(conn: sqlite3.Connection, transaction_ids: Sequence[int] | None = None) -> None:
    """Bring recurring membership up to date for the given active transactions, or all.

    A transaction belongs to the best rule it matches that it was not unlinked from: one with
    an amount before one without, then the lowest holder id. A holder always belongs to its own
    rule. Rules whose holder is deleted are ignored.
    """
    if transaction_ids is not None and not transaction_ids:
        return
    rules = sorted(
        ((holder, merchant, direction, Decimal(amount) if amount is not None else None)
         for holder, merchant, direction, amount in conn.execute(
             "SELECT transaction_id, merchant, direction, amount FROM transaction_recurrence"
             " WHERE transaction_id IN (SELECT id FROM transactions WHERE deleted_at IS NULL)")),
        key=lambda rule: (rule[3] is None, rule[0]))
    holders = {rule[0] for rule in rules}
    excluded = set(conn.execute(
        "SELECT transaction_id, recurrence_id FROM transaction_recurrence_members"
        " WHERE excluded = 1"))
    current = dict(conn.execute(
        "SELECT transaction_id, recurrence_id FROM transaction_recurrence_members"
        " WHERE excluded = 0"))
    conditions, params = ["deleted_at IS NULL"], []
    if transaction_ids is not None:
        conditions.append(f"id IN ({', '.join('?' * len(transaction_ids))})")
        params.extend(transaction_ids)
    rows = conn.execute(
        f"SELECT id, {_MERCHANT}, transaction_type, {_AMOUNT} FROM transactions"
        f" WHERE {' AND '.join(conditions)}", params).fetchall()
    for transaction_id, merchant, transaction_type, amount in rows:
        direction = recurrence.direction_of(transaction_type, amount)
        if transaction_id in holders:
            target: int | None = transaction_id
        else:
            target = next((
                holder for holder, rule_merchant, rule_direction, rule_amount in rules
                if (transaction_id, holder) not in excluded and recurrence.is_member(
                    rule_merchant=rule_merchant, rule_direction=rule_direction,
                    rule_amount=rule_amount, merchant=merchant, direction=direction,
                    amount=amount)), None)
        if current.get(transaction_id) == target:
            continue
        conn.execute(
            "DELETE FROM transaction_recurrence_members"
            " WHERE transaction_id = ? AND excluded = 0", (transaction_id,))
        if target is not None:
            conn.execute(
                "INSERT INTO transaction_recurrence_members (transaction_id, recurrence_id)"
                " VALUES (?, ?)", (transaction_id, target))


def list_recurring(conn: sqlite3.Connection, month: date, today: date) -> dict:
    """The expected occurrences of every active recurring transaction in ``month``.

    ``month`` is any day of the month. Each occurrence has its status for ``today`` and the
    member transaction that satisfied it, if any, and the summary counts and totals them.
    """
    month_start = month.replace(day=1)
    month_end = month.replace(day=calendar.monthrange(month.year, month.month)[1])
    rules = conn.execute(
        f"SELECT transaction_id, {', '.join(_RULE_COLUMNS)}, anchor_date FROM transaction_recurrence"
        " WHERE transaction_id IN (SELECT id FROM transactions WHERE deleted_at IS NULL)"
        " ORDER BY transaction_id").fetchall()
    holders = {t["id"]: t for t in _select_transactions(
        conn, ["deleted_at IS NULL", "id IN (SELECT transaction_id FROM transaction_recurrence)"],
        [])}
    members: dict[int, list[dict]] = {}
    for t in _select_transactions(
        conn, ["deleted_at IS NULL", _IS_MEMBER], []
    ):
        if t["recurring_transaction_id"] is not None:
            members.setdefault(t["recurring_transaction_id"], []).append(t)
    occurrences: list[dict] = []
    totals = {"Expense": Decimal(0), "Income": Decimal(0)}
    for row in rules:
        holder_id, frequency, every, unit, nth, weekday, end_type, end_date, end_count = row[:9]
        item = _rule_item(row)
        schedule = recurrence.schedule_from_rule(
            frequency=frequency, anchor=date.fromisoformat(row[10]), end_type=end_type,
            end_date=date.fromisoformat(end_date) if end_date else None, end_count=end_count,
            interval_every=every, interval_unit=unit, nth=nth, weekday=weekday)
        found = {m["id"]: m for m in members.get(holder_id, [])}
        people = [recurrence.Member(m["id"], date.fromisoformat(m["transaction_date"]))
                  for m in found.values()]
        first = recurrence.first_date(schedule, min((p.day for p in people), default=None))
        expected = recurrence.expected_dates(schedule, first, first, month_end)
        settled = recurrence.settle(expected, people)
        holder = holders[holder_id]
        direction = recurrence.direction_of(holder["transaction_type"], holder["amount"])
        for day in expected:
            if day < month_start:
                continue
            match = settled[day]
            posted = match.day if match else None
            totals[direction] += abs(Decimal(holder["amount"]))
            occurrences.append({
                "recurring_transaction_id": holder_id,
                "merchant": holder["merchant"],
                "amount": holder["amount"],
                "transaction_type": direction,
                "account": holder["friendly_account_name"] or holder["original_account_name"],
                "category": holder["category"],
                "expected_date": day.isoformat(),
                "status": recurrence.status(day, posted, today),
                "posted_date": posted.isoformat() if posted else None,
                "matched_transaction_id": match.id if match else None,
                "matched_amount": found[match.id]["amount"] if match else None,
                "recurrence": item,
            })
    occurrences.sort(key=lambda o: (o["expected_date"], o["recurring_transaction_id"]))
    counts = {k: sum(o["status"] == k for o in occurrences) for k in ("on_time", "late", "pending")}
    return {
        "occurrences": occurrences,
        "summary": {**counts, "expected_out": format(totals["Expense"], "f"),
                    "expected_in": format(totals["Income"], "f")},
    }


# ---- transaction rules ----

@dataclass
class ApplyResult:
    """What applying rules did: transactions changed or created, and per rule how many matching
    transactions a split rule left unsplit because they are reviewed or already split."""

    changed: int = 0
    skipped: dict[int, int] = field(default_factory=dict)
    # The same transactions per rule, as ids, for a preview to say which were left unsplit.
    skipped_ids: dict[int, set[int]] = field(default_factory=dict)


def _load_rules(conn: sqlite3.Connection) -> list[engine.Rule]:
    return [engine.Rule(rule_id, bool(enabled), json.loads(conditions), json.loads(actions))
            for rule_id, enabled, conditions, actions in conn.execute(
                "SELECT id, enabled, conditions, actions FROM rules ORDER BY position")]


def _in(column: str, ids: Sequence[int] | None) -> tuple[str, list[int]]:
    """An SQL condition restricting ``column`` to ``ids``, or none at all when ``ids`` is None."""
    if ids is None:
        return "1", []
    return f"{column} IN ({', '.join('?' * len(ids))})", list(ids)


def apply_rules(
    conn: sqlite3.Connection, transaction_ids: Sequence[int] | None = None
) -> ApplyResult:
    """Make the rule-set state of active transactions match the rules, or of every one if None.

    Rules overwrite fields the user changed by hand: a field a rule sets stops being listed in
    ``pinned_fields``. For each transaction the fields rules set earlier are put back in memory,
    the enabled rules are planned from the top, and only the differences are written, so
    applying twice changes nothing. A transaction in a split group is skipped. A matching split
    rule splits a transaction that is not reviewed, once, and nothing else applies to it. Runs inside the caller's transaction; a failure leaves it to roll back.
    """
    result = ApplyResult()
    if transaction_ids is not None and not transaction_ids:
        return result
    ordered = _load_rules(conn)
    where, params = _in("id", transaction_ids)
    candidates = conn.execute(
        "SELECT id, original_merchant, original_amount, original_account_name, merchant,"
        f" {_AMOUNT}, {_DATE}, category, transaction_type, notes, reviewed_at IS NOT NULL,"
        f" pinned_fields FROM transactions WHERE deleted_at IS NULL AND split_group_id IS NULL"
        f" AND {where} ORDER BY id", params).fetchall()
    where, params = _in("transaction_id", transaction_ids)
    tags: dict[int, set[str]] = {}
    for transaction_id, tag in conn.execute(
        f"SELECT transaction_id, tag FROM transaction_tags WHERE {where}", params
    ):
        tags.setdefault(transaction_id, set()).add(tag)
    effects: dict[int, set[tuple[str, str, int]]] = {}
    for transaction_id, name, detail, rule_id in conn.execute(
        "SELECT transaction_id, field, detail, rule_id FROM transaction_rule_effects"
        f" WHERE {where}", params
    ):
        effects.setdefault(transaction_id, set()).add((name, detail, rule_id))
    relink: list[int] = []
    for (transaction_id, original_merchant, original_amount, account, merchant, amount, day,
         category, transaction_type, notes, reviewed, pinned_text) in candidates:
        stored = {"merchant": merchant, "category": category,
                  "transaction_type": transaction_type, "notes": notes}
        pins = set(_parse_pins(pinned_text))
        old_tags = tags.get(transaction_id, set())
        old_effects = effects.get(transaction_id, set())
        # Put back what rules set earlier.
        base, base_reviewed, base_tags = dict(stored), bool(reviewed), set(old_tags)
        for name, detail, _ in old_effects:
            if name == "tags":
                base_tags.discard(detail)
            elif name == "reviewed":
                base_reviewed = False
            else:
                # A type effect remembers the type the transaction had, which a hand-made
                # one has from the start; the others had none.
                base[name] = (detail or None) if name == "transaction_type" else None
        subject = engine.Subject(
            original_merchant, account, Decimal(original_amount),
            splittable=not base_reviewed, current_amount=Decimal(amount))
        plan = engine.plan(ordered, subject)
        for rule_id in plan.blocked:
            result.skipped[rule_id] = result.skipped.get(rule_id, 0) + 1
            result.skipped_ids.setdefault(rule_id, set()).add(transaction_id)
        want, want_reviewed, want_tags = dict(base), base_reviewed, set(base_tags)
        want_effects: set[tuple[str, str, int]] = set()
        for name, (value, rule_id) in plan.values.items():
            if name == "reviewed":
                want_reviewed = True
            else:
                want[name] = value
            remembered = base[name] if name == "transaction_type" else None
            want_effects.add((name, remembered or "", rule_id))
        for tag, rule_id in plan.tags.items():
            want_tags.add(tag)
            want_effects.add(("tags", tag, rule_id))
        changes = {name: want[name] for name in stored if want[name] != stored[name]}
        if want_reviewed != bool(reviewed):
            changes["reviewed_at"] = datetime.now(UTC).isoformat() if want_reviewed else None
        if changes:
            conn.execute(
                f"UPDATE transactions SET {', '.join(f'{name} = ?' for name in changes)}"
                " WHERE id = ?", (*changes.values(), transaction_id))
        if changes.keys() & {"merchant", "transaction_type"}:
            relink.append(transaction_id)
        if want_tags != old_tags:
            conn.executemany("DELETE FROM transaction_tags WHERE transaction_id = ? AND tag = ?",
                             [(transaction_id, tag) for tag in old_tags - want_tags])
            conn.executemany("INSERT INTO transaction_tags (transaction_id, tag) VALUES (?, ?)",
                             [(transaction_id, tag) for tag in sorted(want_tags - old_tags)])
        taken = {name for name, _ in plan.values.items()} | ({"tags"} if plan.tags else set())
        if pins & taken:
            kept = [name for name in PINNABLE_FIELDS if name in pins - taken]
            conn.execute("UPDATE transactions SET pinned_fields = ? WHERE id = ?",
                         (",".join(kept) or None, transaction_id))
        conn.executemany(
            "DELETE FROM transaction_rule_effects"
            " WHERE transaction_id = ? AND field = ? AND detail = ? AND rule_id = ?",
            [(transaction_id, *effect) for effect in old_effects - want_effects])
        conn.executemany(
            "INSERT INTO transaction_rule_effects (transaction_id, field, detail, rule_id)"
            " VALUES (?, ?, ?, ?)",
            [(transaction_id, *effect) for effect in sorted(want_effects - old_effects)])
        if plan.split is None:
            result.changed += bool(changes) or want_tags != old_tags
        else:
            result.changed += _split_by_rule(
                conn, transaction_id, plan.split, merchant=want["merchant"] or original_merchant,
                transaction_type=want["transaction_type"], amount=amount, day=day)
    _relink(conn, relink)
    return result


def _split_by_rule(
    conn: sqlite3.Connection, transaction_id: int, split: engine.Split, *, merchant: str,
    transaction_type: str | None, amount: str, day: str,
) -> int:
    """Split a transaction as ``split`` says, keeping its merchant, date and direction.

    Returns the number of parts, all of which count as changed. Every part is recorded as set
    by the rule.
    """
    amounts = engine.split_amounts(Decimal(amount), split.parts)
    assert amounts is not None  # the plan only chose this rule because the amounts were valid
    direction = recurrence.direction_of(transaction_type, amount)
    parts = [{"merchant": merchant, "amount": format(part_amount, "f"),
              "transaction_type": direction, "transaction_date": day,
              "category": part.get("category")}
             for part, part_amount in zip(split.parts, amounts, strict=True)]
    items = split_transaction(conn, transaction_id, parts, pin=False)
    assert items is not None
    conn.executemany(
        "INSERT INTO transaction_rule_effects (transaction_id, field, detail, rule_id)"
        " VALUES (?, 'split', '', ?)", [(item["id"], split.rule_id) for item in items])
    return len(items)


def _matching_ids(conn: sqlite3.Connection) -> dict[int, list[int]]:
    """For every rule, enabled or not, the ids of the active transactions its conditions match.

    The parts a split created are not included, only the transaction that was split (the part
    with the lowest id of its group).
    """
    ordered = _load_rules(conn)
    found: dict[int, list[int]] = {rule.id: [] for rule in ordered}
    for transaction_id, merchant, amount, account in conn.execute(
        "SELECT id, original_merchant, original_amount, original_account_name FROM transactions"
        " WHERE deleted_at IS NULL AND (split_group_id IS NULL OR id = (SELECT MIN(id)"
        " FROM transactions AS s WHERE s.split_group_id = transactions.split_group_id))"
        " ORDER BY id"
    ):
        subject = engine.Subject(merchant, account, Decimal(amount))
        for rule in ordered:
            if engine.matches(rule, subject):
                found[rule.id].append(transaction_id)
    return found


def matched_counts(conn: sqlite3.Connection) -> dict[int, int]:
    """For every rule, how many active transactions its conditions match."""
    return {rule_id: len(ids) for rule_id, ids in _matching_ids(conn).items()}


class UnknownRuleError(LookupError):
    """There is no rule with that id."""


class RuleRequestError(ValueError):
    """The request names something that does not exist or cannot be done to the rules."""


def list_rules(conn: sqlite3.Connection) -> list[dict]:
    """Every rule in run order, with how many active transactions its conditions match."""
    counts = matched_counts(conn)
    return [
        {"id": rule_id, "name": name, "position": position, "enabled": bool(enabled),
         "conditions": json.loads(conditions), "actions": json.loads(actions),
         "matched_count": counts[rule_id]}
        for rule_id, name, position, enabled, conditions, actions in conn.execute(
            "SELECT id, name, position, enabled, conditions, actions FROM rules"
            " ORDER BY position")]


def _canonical_actions(conn: sqlite3.Connection, actions: Mapping[str, Any]) -> dict[str, Any]:
    """``actions`` with every category in the category list's own spelling.

    ``UnknownCategoryError`` if one is not in the list.
    """
    if "fields" in actions:
        fields = dict(actions["fields"])
        if "category" in fields:
            fields["category"] = resolve_category(conn, fields["category"])
        return {"fields": fields}
    return {"split": [
        {**part, "category": None if part.get("category") is None
         else resolve_category(conn, part["category"])} for part in actions["split"]]}


def _rule_response(conn: sqlite3.Connection, rule_id: int, result: ApplyResult) -> dict:
    [rule] = [item for item in list_rules(conn) if item["id"] == rule_id]
    return {"rule": rule,
            "result": {"changed": result.changed, "skipped": result.skipped.get(rule_id, 0)}}


def create_rule(
    conn: sqlite3.Connection, *, name: str, conditions: list[dict[str, Any]],
    actions: Mapping[str, Any], enabled: bool = True, position: int | None = None,
) -> dict:
    """Store a rule, by default last, apply the rules and return ``{"rule", "result"}``.

    ``result`` has ``changed`` and ``skipped``, how many transactions the rules changed or
    created and how many matching transactions a split rule left unsplit.
    ``UnknownCategoryError`` for a category not in the list; ``RuleRequestError`` for a
    position past the end. All of it happens in the caller's transaction.
    """
    actions = _canonical_actions(conn, actions)
    (count,) = conn.execute("SELECT COUNT(*) FROM rules").fetchone()
    if position is None:
        position = count + 1
    elif position > count + 1:
        raise RuleRequestError(f"position must be between 1 and {count + 1}")
    conn.execute("UPDATE rules SET position = position + 1 WHERE position >= ?", (position,))
    cursor = conn.execute(
        "INSERT INTO rules (name, position, enabled, conditions, actions, created_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        (name, position, int(enabled), _rule_json(conditions), _rule_json(actions),
         datetime.now(UTC).isoformat()))
    rule_id = cursor.lastrowid
    assert rule_id is not None
    return _rule_response(conn, rule_id, apply_rules(conn))


def update_rule(
    conn: sqlite3.Connection, rule_id: int, changes: Mapping[str, Any]
) -> dict:
    """Change a rule's ``name``, ``enabled``, ``conditions`` and/or ``actions``, apply the rules
    and return ``{"rule", "result"}`` as ``create_rule`` does.

    ``UnknownRuleError`` if there is no such rule, ``UnknownCategoryError`` for a category that
    is not in the list; nothing is changed in either case.
    """
    if conn.execute("SELECT 1 FROM rules WHERE id = ?", (rule_id,)).fetchone() is None:
        raise UnknownRuleError(rule_id)
    values: dict[str, Any] = dict(changes)
    if "actions" in values:
        values["actions"] = _rule_json(_canonical_actions(conn, values["actions"]))
    if "conditions" in values:
        values["conditions"] = _rule_json(values["conditions"])
    if "enabled" in values:
        values["enabled"] = int(values["enabled"])
    if values:
        conn.execute(
            f"UPDATE rules SET {', '.join(f'{name} = ?' for name in values)} WHERE id = ?",
            (*values.values(), rule_id))
    return _rule_response(conn, rule_id, apply_rules(conn))


def delete_rule(conn: sqlite3.Connection, rule_id: int, *, keep_changes: bool = False) -> int:
    """Delete a rule and return how many transactions the rules then changed.

    By default what the rule set is reverted (and later rules take its place). With
    ``keep_changes`` the values stay and are pinned, as if the user had set them (a later rule
    that sets the same field can still overwrite them). Transactions
    the rule split stay split. ``UnknownRuleError`` if there is no such rule.
    """
    row = conn.execute("SELECT position FROM rules WHERE id = ?", (rule_id,)).fetchone()
    if row is None:
        raise UnknownRuleError(rule_id)
    changed = 0
    if keep_changes:
        by_transaction: dict[int, list[str]] = {}
        for transaction_id, name in conn.execute(
            "SELECT transaction_id, field FROM transaction_rule_effects"
            " WHERE rule_id = ? AND field != 'split'", (rule_id,)).fetchall():
            by_transaction.setdefault(transaction_id, []).append(name)
        for transaction_id, names in by_transaction.items():
            _pin(conn, transaction_id, sorted(set(names)))
    else:
        # Disabled, the rule's effects are reverted by the run; they go with the rule after.
        conn.execute("UPDATE rules SET enabled = 0 WHERE id = ?", (rule_id,))
        changed = apply_rules(conn).changed
    conn.execute("DELETE FROM rules WHERE id = ?", (rule_id,))
    conn.execute("UPDATE rules SET position = position - 1 WHERE position > ?", (row[0],))
    return changed + apply_rules(conn).changed


def reorder_rules(conn: sqlite3.Connection, ids: Sequence[int]) -> list[dict]:
    """Put the rules in the order ``ids``, which must list every rule once, and apply them.

    ``RuleRequestError`` otherwise.
    """
    existing = {rule_id for (rule_id,) in conn.execute("SELECT id FROM rules")}
    if len(ids) != len(existing) or set(ids) != existing:
        raise RuleRequestError("ids must list every rule exactly once")
    conn.executemany("UPDATE rules SET position = ? WHERE id = ?",
                     [(position, rule_id) for position, rule_id in enumerate(ids, 1)])
    apply_rules(conn)
    return list_rules(conn)


def _preview_state(conn: sqlite3.Connection) -> dict[int, dict]:
    """What a preview compares: the fields a rule can change, for each active unsplit transaction."""
    state = {
        transaction_id: {"merchant": merchant, "category": category,
                         "transaction_type": transaction_type, "notes": notes,
                         "reviewed": bool(reviewed), "tags": []}
        for transaction_id, merchant, category, transaction_type, notes, reviewed in conn.execute(
            f"SELECT id, {_MERCHANT}, category, transaction_type, notes, reviewed_at IS NOT NULL"
            " FROM transactions WHERE deleted_at IS NULL AND split_group_id IS NULL")}
    tags: dict[int, list[str]] = {}
    for transaction_id, tag in conn.execute(
        "SELECT transaction_id, tag FROM transaction_tags ORDER BY tag"
    ):
        tags.setdefault(transaction_id, []).append(tag)
    for transaction_id, fields in state.items():
        fields["tags"] = tags.get(transaction_id, [])
    return state


_PREVIEW_SAMPLE = 5
_OUTCOME_ORDER = {"changes": 0, "unchanged": 1, "skipped": 2}


def preview_rule(
    conn: sqlite3.Connection, *, name: str, conditions: list[dict[str, Any]],
    actions: Mapping[str, Any], enabled: bool = True, position: int | None = None,
    rule_id: int | None = None,
) -> dict:
    """What saving a rule would do, without saving anything.

    The rule is saved and applied exactly as ``create_rule`` (or, with ``rule_id``,
    ``update_rule``) would, the result is compared with the state before, and everything is
    rolled back. The connection must not have uncommitted changes. Errors are those of the real
    operations; an unknown ``rule_id`` is a ``RuleRequestError`` here.

    Every matching transaction is ``changes``, ``unchanged`` or ``skipped`` (a split rule left
    it unsplit), and ``would_change``, ``unchanged`` and ``skipped`` add up to ``matched``. The
    sample lists up to five, changes first, newest first, each with what changed. For an edit
    the comparison is with the state the stored rule leaves.
    """
    try:
        before = _preview_state(conn)
        if rule_id is None:
            saved = create_rule(
                conn, name=name, conditions=conditions, actions=actions, enabled=enabled,
                position=position)
        else:
            try:
                saved = update_rule(conn, rule_id, {
                    "name": name, "conditions": conditions, "actions": actions,
                    "enabled": enabled})
            except UnknownRuleError as exc:
                raise RuleRequestError("rule_id is not a rule") from exc
        saved_id = saved["rule"]["id"]
        matching = _matching_ids(conn)[saved_id]
        # Applying again changes nothing and says which transactions the rule left unsplit.
        skipped_ids = apply_rules(conn).skipped_ids.get(saved_id, set())
        after = _preview_state(conn)
        outcomes: dict[int, tuple[str, list[dict]]] = {}
        for transaction_id in matching:
            if transaction_id in skipped_ids:
                outcomes[transaction_id] = ("skipped", [])
                continue
            changes = _preview_changes(conn, transaction_id, before.get(transaction_id),
                                       after.get(transaction_id))
            outcomes[transaction_id] = ("changes" if changes else "unchanged", changes)
        dates = dict(conn.execute(f"SELECT id, {_DATE} FROM transactions WHERE deleted_at IS NULL"))
        ranked = sorted(matching, key=lambda t: (dates.get(t, ""), t), reverse=True)
        ranked.sort(key=lambda t: _OUTCOME_ORDER[outcomes[t][0]])
        top = ranked[:_PREVIEW_SAMPLE]
        items = {item["id"]: item for item in _select_transactions(
            conn, [f"id IN ({', '.join('?' * len(top))})"], top)} if top else {}
        sample = [{**items[t], "outcome": outcomes[t][0], "changes": outcomes[t][1]}
                  for t in top]
        counts = [sum(1 for o, _ in outcomes.values() if o == kind) for kind in _OUTCOME_ORDER]
        return {"matched": len(matching), "would_change": counts[0], "unchanged": counts[1],
                "skipped": counts[2], "sample": sample}
    finally:
        conn.rollback()


def _preview_changes(
    conn: sqlite3.Connection, transaction_id: int, before: dict | None, after: dict | None,
) -> list[dict]:
    """The fields that differ for one transaction, or its split into parts."""
    if before is None:
        return []  # already split before the rule: nothing here for it to change
    if after is None:
        (parts,) = conn.execute(
            "SELECT COUNT(*) FROM transactions WHERE deleted_at IS NULL AND split_group_id ="
            " (SELECT split_group_id FROM transactions WHERE id = ?)", (transaction_id,)
        ).fetchone()
        return [{"field": "split", "before": None, "after": parts}]
    return [{"field": name, "before": before[name], "after": after[name]}
            for name in ("merchant", "category", "transaction_type", "notes", "tags", "reviewed")
            if before[name] != after[name]]

