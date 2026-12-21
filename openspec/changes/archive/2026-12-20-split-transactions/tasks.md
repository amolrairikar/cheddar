## 1. Persistence

- [x] 1.1 Add a nullable split group column to the transactions table and column list in `api/db.py`, with the in-place upgrade for older databases; verify a new test in `tests/db/test_db.py` upgrades an old database without changing data and reopens cleanly
- [x] 1.2 Report `split_group_id` in transaction queries only while two or more active rows share it; verify tests cover never split, other part deleted, and restored
- [x] 1.3 Add `split_transaction` in `api/db.py` that checks the Decimal sum, updates part 1, inserts parts 2+ (same account names, needing review, no source email) and returns all parts in one SQLite transaction; verify tests for the happy path, sum mismatch, unknown category and rollback on failure

## 2. API

- [x] 2.1 Add `split_group_id` to `TransactionItem` and add `SplitPart`, `SplitRequest` (2 to 20 parts) and `SplitResponse` in `api/schemas.py`; verify validation tests for blank merchant, bad date, bad amount and part count
- [x] 2.2 Add `POST /transactions/{id}/split` in `api/routers/transactions.py` with 404, 422 and 500 handling and logging like the update endpoint; verify tests in `tests/api` for each scenario in the transaction-api spec, including a split during a refresh
- [x] 2.3 No `api/API_REFERENCE.md` or other endpoint docs exist in the repo, so there is nothing to update (verified by searching README.md and docs/)

## 3. UI data layer

- [x] 3.1 Add `split_group_id` to `Transaction` and a `splitTransaction` request in `ui/src/lib/transactions.ts`; verify type check passes
- [x] 3.2 Add the split state helpers (cents arithmetic, even split with leftover cent, remainder, balanced check) and verify unit-level checks or Playwright coverage for `$10.00` into three parts

## 4. UI split view

- [x] 4.1 Add the "Split transaction" button to `EditPanel` and the split view (summary and progress bar, Split evenly, Add part, part cards with category pills and tag editor, sticky submit) matching the design mock; verify against the mock in the browser
- [x] 4.2 Add `splitOne` to `TransactionsPage.tsx`: call the API, update part 1, add the other parts, show the notice with Undo (deletes new parts, patches part 1 back), show an error notice on failure; verify by splitting and undoing in the running app
- [x] 4.3 Add the split icon to `TransactionsTable.tsx` with an accessible name; verify it shows only on split transactions

## 5. End-to-end checks

- [x] 5.1 Extend `ui/e2e/mocks.ts` and `ui/e2e/pages/transaction-panel.ts` and add `ui/e2e/transactions-split.spec.ts` covering balance, remainder, add and remove part, per-part category and tags, success, undo, cancel and failure; verify the Playwright suite passes
- [x] 5.2 Run `pytest`, the UI lint and type check, and the accessibility spec; verify all pass
