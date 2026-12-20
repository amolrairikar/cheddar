## 1. Database schema and upgrade

- [x] 1.1 In `api/db.py`, update `SCHEMA` so a new database has nullable `source_email_id` (still `UNIQUE`), `reviewed_at`, `notes` and `transaction_date` on `transactions`, plus the `categories` table; verify with a `tests/db/test_db.py` test that a new database accepts two rows with NULL `source_email_id` and rejects a duplicate non-NULL one
- [x] 1.2 Extend `_upgrade` to add the three new columns to an older `transactions` table; verify with a test that opens an old-schema database and checks existing rows are unchanged, need review, and have no notes or edited date
- [x] 1.3 Add the table-rebuild step to `_upgrade` (foreign keys off, `BEGIN IMMEDIATE`, re-check, copy with explicit columns, drop, rename, `foreign_key_check`, commit, foreign keys back on, rollback on error); verify with tests using the legacy-schema fixtures that ids, tags, deletion times, edits and source email IDs survive, that a manual row can then be inserted, and that a second open changes nothing
- [x] 1.4 Add a failure test for the rebuild (for example a forced error mid-copy) and verify the old table, its rows and its tags are intact and foreign keys are back on
- [x] 1.5 Seed the default categories and backfill used ones on every open with `INSERT OR IGNORE`; verify with tests for a new database (eleven defaults with colors), an old database with a `Gifts` transaction, case variants merged, and a customized color kept on reopen
- [x] 1.6 Update `test_missing_source_email_id_rejected` so the parsed-transaction path still requires an id while the table allows NULL, and verify the db tests pass

## 2. Database functions

- [x] 2.1 Add the new columns to the list/select queries (`transaction_date` as the effective date, `reviewed` from `reviewed_at`, `notes`, `manual` from `source_email_id IS NULL`) and switch the `start_date`/`end_date` filters to the effective date; verify with tests for edited dates at range boundaries and the new item keys
- [x] 2.2 Extend `update_transaction` for `notes`, `transaction_date` and `reviewed` (set now or clear), including blank-notes clearing and `null` revert of the date; verify with tests that the timestamp and other values are unchanged
- [x] 2.3 Add a category resolver that matches with `casefold` and returns the list's spelling, and use it in `update_transaction` inside the write transaction, raising a specific error for an unknown name; verify with tests for case-insensitive match and an unknown category leaving the row unchanged
- [x] 2.4 Add `create_transaction` (NULL source email, midnight-UTC timestamp, original values from the request, unreviewed, tags, category resolved) and verify with tests that it returns the full item and survives a later `save_transaction`
- [x] 2.5 Add `restore_transactions` mirroring `soft_delete_transactions`; verify with tests for deleted, active, unknown and duplicate ids, and that tags, edits, notes and review status survive delete and restore
- [x] 2.6 Add `list_categories` and `create_category` (casefold duplicate check, trimmed name); verify with tests for ordering, duplicates in different case and non-ASCII names

## 3. API

- [x] 3.1 In `api/schemas.py`, add `transaction_date`, `reviewed`, `notes` and `manual` to `TransactionItem`; add `notes`, `transaction_date` and `reviewed` to `TransactionUpdate` (date format check, 2000-character notes limit, `null` rejected for `reviewed`, `changes()` mapping); verify with API tests for each valid and invalid value in the spec scenarios
- [x] 3.2 Add `TransactionCreate`, `RestoreRequest/Response` and category models to `api/schemas.py` (extra fields forbidden, `#rrggbb` color pattern, 50-character name limit); verify with tests that unknown fields and bad values answer 422
- [x] 3.3 Add `POST /transactions` (201) and `POST /transactions/restore` to `api/routers/transactions.py`, mapping an unknown category to 422 and database errors to 500 with logging like the existing endpoints; verify with API tests including a failing database
- [x] 3.4 Add `api/routers/categories.py` with `GET /categories` and `POST /categories` (201, 409 on duplicate, 422, 500) and include it in `api/main.py`; verify with API tests for every spec scenario
- [x] 3.5 Make `PATCH /transactions/{id}` return 422 for an unknown category and accept the new fields; verify with the update-endpoint tests, including during a refresh (no 409)
- [x] 3.6 Add `PATCH`, `POST` and `DELETE` to `allow_methods` in `api/main.py` and update the comment; verify in `tests/api/test_main.py` that preflights from a loopback origin allow them, a disallowed origin gets no allow header, and `TRACE` is not listed

## 4. Verify

- [x] 4.1 Run `pytest` for the whole repo (including `tests/integration/test_compose_hot_reload.py` if Docker is available, and check its inserts still work with the nullable column) and verify everything passes
- [x] 4.2 Run the API against a copy of a real older `cheddar.db`; verify with `curl` that the upgrade keeps all transactions and tags, `GET /transactions` shows the new fields, and create, patch (`reviewed`, `notes`, `transaction_date`, `category`), delete, restore and category create all behave as specified
- [x] 4.3 Run `openspec validate extend-transactions-api --strict` and verify it passes
