## Context

`transactions.account` is a `TEXT NOT NULL` column created by `SCHEMA` in `api/db.py`. Existing databases are upgraded by `_upgrade()`, which only appends missing nullable `TEXT` columns found via `PRAGMA table_info`. Parsers produce `Transaction.account`, and `save_transaction` stores it. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Rename the stored column and the API field/filter to `original_account_name`, and add a nullable `friendly_account_name`, with no data loss on existing databases.

**Non-Goals:**
- No way to set `friendly_account_name` (no endpoint, no filter on it).
- No change to `investment_positions.account`, the position API, parsers or `Transaction.account`.
- No backward-compatible alias for the old `account` key or parameter.

## Decisions

- **Rename with `ALTER TABLE ... RENAME COLUMN`** inside `_upgrade()`, run only when `account` exists and `original_account_name` does not. SQLite 3.25+ supports it (3.54 is installed); it keeps data and rewrites no table. Alternative, copy to a new table, was rejected as heavier and riskier. The rename runs before the add-missing-columns loop, which gains `friendly_account_name`.
- **Parser model unchanged.** `save_transaction` maps `t.account` to `original_account_name`, which keeps the change out of every parser and fixture.
- **Clean API break, no alias.** The user chose to rename in the API; the project has a single known consumer (the UI), which does not use the field. Requests still using `account` as a filter are ignored like any unknown query parameter.
- **`friendly_account_name` stays outside `EDITABLE_COLUMNS`**, so `PATCH` already returns 422 for it; no new code is needed beyond tests.

## Risks / Trade-offs

- [External API clients break on the rename] → Marked **BREAKING** in the proposal; no known clients besides the UI.
- [`SCHEMA` runs before `_upgrade` on old databases] → `CREATE TABLE IF NOT EXISTS` leaves old tables alone, so `_upgrade` still sees the old column name. Covered by an upgrade test.
- [Hard-coded column lists in tests, e.g. `SEED_TRANSACTION`] → Update them in the same change.

## Migration Plan

Automatic on opening the database: rename, then add the new column. Opening an upgraded database changes nothing. Rollback is restoring a backup of `cheddar.db`; the old code cannot read the renamed column.
