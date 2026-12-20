"""SQLite storage for parsed transactions and investment positions."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterable, Mapping, Sequence
from contextlib import suppress
from datetime import UTC, date, datetime
from typing import cast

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
    transaction_date TEXT
)"""

_TRANSACTION_COLUMNS = (
    "id", "source_email_id", "original_merchant", "original_amount", "original_account_name",
    "transaction_timestamp", "category", "transaction_type", "deleted_at", "merchant", "amount",
    "friendly_account_name", "reviewed_at", "notes", "transaction_date",
)

SCHEMA = f"""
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
    color TEXT
);
"""

DEFAULT_CATEGORIES = (
    ("Groceries", "#5e9b4a"), ("Dining", "#e0742c"), ("Transport", "#3f7fb3"),
    ("Shopping", "#a35fb5"), ("Bills & Utilities", "#7a6a4f"), ("Entertainment", "#d1488b"),
    ("Health", "#2f9e9a"), ("Travel", "#4b5fc4"), ("Home", "#b5832d"), ("Income", "#2f6b2f"),
    ("Transfer", "#9a9a9a"),
)


class UnknownCategoryError(ValueError):
    """The category is not in the category list."""


class DuplicateCategoryError(ValueError):
    """A category with the same name, ignoring case, already exists."""


# Transaction columns a client may edit directly. merchant, amount and transaction_date
# override the originals. ``tags`` and ``reviewed`` are also editable but are not columns.
EDITABLE_COLUMNS = frozenset(
    {"merchant", "amount", "category", "transaction_type", "notes", "transaction_date"})

# The merchant, amount and date a client sees: the edit if there is one, else the original.
# Stored timestamps are UTC ISO 8601, so the first 10 characters are the UTC date.
_MERCHANT = "COALESCE(merchant, original_merchant)"
_AMOUNT = "COALESCE(amount, original_amount)"
_DATE = "COALESCE(transaction_date, substr(transaction_timestamp, 1, 10))"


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
                   "reviewed_at", "notes", "transaction_date"):
        if column not in columns:
            conn.execute(f"ALTER TABLE transactions ADD COLUMN {column} TEXT")
    _allow_missing_source_email(conn)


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


def _seed_categories(conn: sqlite3.Connection) -> None:
    """Make sure the default categories and every category in use are in the list.

    Existing entries are never changed, so this is safe on every open.
    """
    conn.executemany("INSERT OR IGNORE INTO categories (name, color) VALUES (?, ?)",
                     DEFAULT_CATEGORIES)
    conn.execute(
        "INSERT OR IGNORE INTO categories (name) SELECT category FROM transactions"
        " WHERE category IS NOT NULL AND trim(category) != '' GROUP BY category"
        " ORDER BY category")
    conn.commit()


def save_transaction(conn: sqlite3.Connection, t: Transaction, source_email_id: str) -> None:
    """Store a transaction; one already stored for the same email is left unchanged."""
    if not source_email_id:
        raise ValueError("a parsed transaction needs a source email id")
    conn.execute(
        "INSERT INTO transactions (source_email_id, original_merchant, original_amount,"
        " original_account_name, transaction_timestamp) VALUES (?, ?, ?, ?, ?)"
        " ON CONFLICT (source_email_id) DO NOTHING",
        (source_email_id, t.merchant, str(t.amount), t.account, t.timestamp),
    )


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
    conn: sqlite3.Connection, transaction_id: int, changes: Mapping[str, object]
) -> dict | None:
    """Apply ``changes`` to an active transaction and return it, or None if there is none.

    Keys are ``EDITABLE_COLUMNS``, ``tags`` and ``reviewed``. A None column value clears or
    reverts it, ``tags`` replaces all of the transaction's tags, and ``reviewed`` marks the
    transaction reviewed (now) or needing review. Absent keys are left unchanged. A category
    is stored with the category list's spelling; ``UnknownCategoryError`` is raised, before
    anything is changed, when it is not in the list.
    """
    if unknown := changes.keys() - EDITABLE_COLUMNS - {"tags", "reviewed"}:
        raise ValueError(f"columns cannot be edited: {', '.join(sorted(unknown))}")
    columns = {name: value for name, value in changes.items() if name not in ("tags", "reviewed")}
    if columns.get("category") is not None:
        columns["category"] = resolve_category(conn, cast("str", columns["category"]))
    if "reviewed" in changes:
        columns["reviewed_at"] = datetime.now(UTC).isoformat() if changes["reviewed"] else None
    # With no column changes, a no-op assignment still tells whether the row is active.
    assignments = ", ".join(f"{name} = ?" for name in columns) or "id = id"
    cursor = conn.execute(
        f"UPDATE transactions SET {assignments} WHERE id = ? AND deleted_at IS NULL",
        (*columns.values(), transaction_id),
    )
    if not cursor.rowcount:
        return None
    if "tags" in changes:
        _replace_tags(conn, transaction_id, cast("Iterable[str]", changes["tags"]))
    [item] = _select_transactions(conn, ["id = ?"], [transaction_id])
    return item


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
    """
    if category is not None:
        category = resolve_category(conn, category)
    cursor = conn.execute(
        "INSERT INTO transactions (original_merchant, original_amount, original_account_name,"
        " transaction_timestamp, category, transaction_type, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (merchant, amount, account, f"{transaction_date}T00:00:00+00:00", category,
         transaction_type, notes),
    )
    transaction_id = cursor.lastrowid
    assert transaction_id is not None
    _replace_tags(conn, transaction_id, tags)
    [item] = _select_transactions(conn, ["id = ?"], [transaction_id])
    return item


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
    return restored


def list_categories(conn: sqlite3.Connection) -> list[dict]:
    """Every category with its color (None when unset), ordered by name ignoring case."""
    rows = conn.execute("SELECT name, color FROM categories").fetchall()
    rows.sort(key=lambda row: (row[0].casefold(), row[0]))
    return [{"name": name, "color": color} for name, color in rows]


def create_category(conn: sqlite3.Connection, name: str, color: str | None) -> dict:
    """Add a category; ``DuplicateCategoryError`` if one exists with the same name ignoring case."""
    if conn.execute(
        "SELECT 1 FROM categories WHERE casefold(name) = casefold(?)", (name,)
    ).fetchone():
        raise DuplicateCategoryError(name)
    conn.execute("INSERT INTO categories (name, color) VALUES (?, ?)", (name, color))
    return {"name": name, "color": color}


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
        " source_email_id IS NULL, deleted_at FROM transactions"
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
            "deleted_at")
    items = [dict(zip(keys, row), tags=tags.get(row[0], [])) for row in rows]
    for item in items:
        item["reviewed"] = bool(item["reviewed"])
        item["manual"] = bool(item["manual"])
    return items
