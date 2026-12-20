## Context

The API stores transactions in SQLite (`api/db.py`). Originals (`original_merchant`, `original_amount`, `original_account_name`, `transaction_timestamp`) are immutable, and edits live in separate nullable columns that are read with `COALESCE` (`_MERCHANT`, `_AMOUNT`). `connect()` runs `SCHEMA` (`CREATE TABLE IF NOT EXISTS`) and then `_upgrade()`, which adds missing columns with `ALTER TABLE ADD COLUMN`. `transactions.source_email_id` is `NOT NULL UNIQUE` and exists so a refresh never stores the same email twice (`save_transaction` uses `ON CONFLICT (source_email_id) DO NOTHING`). `transaction_tags` references `transactions(id)` with `ON DELETE CASCADE`, and `connect()` turns `PRAGMA foreign_keys = ON`. Category is free text today. CORS is configured in `api/main.py` and specified in `position-api`. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Add the stored fields and endpoints the Transactions page needs, following the existing patterns (override columns, `PATCH` semantics, soft delete).
- Upgrade existing databases in place without losing any data.

**Non-Goals:**
- Server-side search, sorting or pagination (the UI filters client-side).
- Deleting, renaming or recoloring categories, and bulk endpoints.
- Splitting transactions.
- Any UI change.

## Decisions

- **Optional `source_email_id`, not a placeholder.** A manual transaction has no email, so the column becomes nullable and stays `UNIQUE`; SQLite allows many NULLs under a unique index, so email dedupe is unchanged. Alternative: store a generated `manual:<uuid>`. Rejected: it puts a fake value in a column whose meaning is "the email this came from", and `manual` could then only be inferred from a string prefix. `manual` in responses is `source_email_id IS NULL`. `save_transaction` still requires an id for parsed transactions.
- **Table rebuild to drop `NOT NULL`.** SQLite cannot alter a column's nullability, so `_upgrade` rebuilds the table, following SQLite's documented procedure. It runs only when `PRAGMA table_info` reports `source_email_id` as `notnull`. Steps: `PRAGMA foreign_keys = OFF` (a no-op inside a transaction, so it comes first) → `BEGIN IMMEDIATE` → re-check `notnull` inside the transaction, so two openers cannot both rebuild → create `transactions_new` with the current schema → copy every row with an explicit column list → drop `transactions` → rename `transactions_new` → `PRAGMA foreign_key_check` (any row means roll back and raise) → `COMMIT` → `PRAGMA foreign_keys = ON`. Foreign keys must be off because dropping `transactions` with them on would cascade-delete every row of `transaction_tags`. Row ids are copied, so tag links stay valid. Any failure rolls back and re-enables foreign keys, leaving the old table. The three new columns are added before the rebuild, so one explicit column list covers both. Alternative: create a second table and migrate over time. Rejected as more moving parts for no gain.
- **Review status is a timestamp.** `reviewed_at TEXT` (UTC ISO 8601, null means needs review), mirroring `deleted_at`. The API exposes `reviewed: bool` and accepts `reviewed: true|false` in `PATCH`; the database layer translates to "now" or NULL. It also records when a transaction was reviewed, which may be useful later. A refresh never touches it. `null` is rejected for `reviewed` (there is no third state), using the same approach the model already uses for `tags`.
- **Notes and edited date follow the override pattern.** `notes TEXT` (trimmed, at most 2000 characters, blank stored as NULL) and `transaction_date TEXT` (`YYYY-MM-DD`). The effective date is `COALESCE(transaction_date, substr(transaction_timestamp, 1, 10))`, exposed as `transaction_date` and used by the `start_date`/`end_date` filters in place of the raw timestamp's date. `transaction_timestamp` stays the original, like the other `original_*` values. Alternative: overwrite the timestamp. Rejected because it loses the original.
- **Categories: a table plus application-level enforcement.** `categories(name TEXT PRIMARY KEY COLLATE NOCASE, color TEXT)`. `transactions.category` stays text, with no foreign key: a foreign key would force a rewrite on case differences and reject older free-text rows, and the spec says a stored category keeps its value. Instead `PATCH` and `POST /transactions` resolve the requested name against the list inside the same database transaction as the write, store the list's spelling, and answer 422 when no category matches. Resolution and the duplicate check on `POST /categories` compare with the existing `casefold` function, because `NOCASE` only folds ASCII; `NOCASE` on the primary key is the backstop. Alternative: a free-text list derived from transactions (no table). Rejected earlier in planning: it cannot hold colors or categories that no transaction uses yet.
- **Seeding on every open, idempotently.** `connect()` runs `INSERT OR IGNORE` for the eleven defaults (with the prototype's colors), then `INSERT OR IGNORE ... SELECT DISTINCT category ... ORDER BY category` for categories already used, including deleted transactions. Nothing can delete a category in this change, so re-seeding never undoes a user choice, and a customized default is kept because `OR IGNORE` skips existing names.
- **Manual transactions.** `POST /transactions` inserts with a NULL `source_email_id`, original merchant, amount and account taken from the request, and `transaction_timestamp` set to `<date>T00:00:00+00:00` (the format the parsers store). The date is also stored as the timestamp's date, so no edited date is needed. They start unreviewed. Validation reuses the update model's field types; the create model rejects unknown fields as the update model does. `amount` follows the update endpoint (any finite decimal of at most 20 digits) so the two cannot disagree.
- **Restore mirrors delete.** `POST /transactions/restore` with `{ids}` clears `deleted_at` for deleted rows and reports `restored` and `not_found`, reusing the `DeleteRequest` body shape. It is a `POST` on a fixed sub-path, so it cannot collide with `PATCH /transactions/{id}`. Alternative: `PATCH` with `deleted_at: null`. Rejected: `deleted_at` is protected, and the update endpoint 404s on deleted rows.
- **CORS.** `allow_methods` gains `PATCH`, `POST` and `DELETE`; the comment in `api/main.py` is updated. The loopback-only origin regex is unchanged. The requirement lives in `position-api`, so that spec is modified. Its old "writes not allowed" scenario keeps its name and now covers other origins.

## Risks / Trade-offs

- [The rebuild fails or is interrupted partway] → It runs in one transaction with foreign keys off, rolls back on any error, and checks `foreign_key_check` before committing. Tests cover an old-schema database with tags, a deleted row and edits.
- [Dropping the table cascades deletes into `transaction_tags` if foreign keys are left on] → The pragma is set before the transaction starts, and a test asserts the tags survive.
- [Two processes open an old database at once] → `BEGIN IMMEDIATE` plus the re-check inside the transaction makes the second opener a no-op.
- [`NOCASE` only folds ASCII, so `Café` and `CAFÉ` differ at the index level] → Application-level `casefold` checks reject the duplicate before the index sees it; the index only backs up the ASCII case.
- [A stored category differs in case from its list entry after an upgrade] → Accepted: the spec keeps stored values, and list filters already ignore case.
- [Older code reading a rebuilt database] → The table keeps all earlier columns and only relaxes a constraint, so it keeps working; the new columns and tables are ignored. Back up `cheddar.db` before upgrading if you may roll back.

## Migration Plan

1. Deploy the new API. The first open of an existing database adds the new columns, creates and fills `categories`, and rebuilds `transactions` once. Later opens do nothing.
2. Rollback: restore the backed-up `cheddar.db`. The rebuilt database also still works with the previous release, which ignores the additions.
