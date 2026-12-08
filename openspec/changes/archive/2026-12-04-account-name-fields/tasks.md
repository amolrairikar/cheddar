## 1. Database

- [x] 1.1 In `api/db.py`, update `SCHEMA` (`original_account_name TEXT NOT NULL`, nullable `friendly_account_name TEXT`), `save_transaction`, `_select_transactions` and `list_transactions` (filter on `original_account_name`); verify with `uv run pytest tests/db`
- [x] 1.2 In `_upgrade()`, rename `account` to `original_account_name` when needed and add `friendly_account_name`; verify a database with the old column keeps its data and a second open changes nothing

## 2. API

- [x] 2.1 Update `TransactionItem` in `api/schemas.py` to return `original_account_name` and `friendly_account_name`, and rename the `account` query parameter in `api/routers/transactions.py`; verify `GET /transactions` output and filter with `uv run pytest tests/api`
- [x] 2.2 Verify `PATCH /transactions/{id}` returns 422 for `original_account_name` and `friendly_account_name` (test)

## 3. Tests

- [x] 3.1 Update `tests/db/test_db.py` (old-schema upgrade test, selects, account filter) and `tests/api/test_main.py` (protected-field, filter and response tests); verify `uv run pytest` passes
- [x] 3.2 Update `SEED_TRANSACTION` in `tests/integration/test_compose_hot_reload.py` to the new column name; verify the file imports and, if Docker is available, the test passes

## 4. Final check

- [x] 4.1 Copy `cheddar.db` to a scratch path, open it with `connect()`, and verify `PRAGMA table_info(transactions)` shows both new columns with data intact
