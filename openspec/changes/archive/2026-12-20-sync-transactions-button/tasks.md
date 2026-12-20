## 1. API client and message helper

- [x] 1.1 Add `syncTransactions()` (POST `/refresh` through the shared `request()` helper) and a `RefreshResult` type to `ui/src/lib/transactions.ts`; confirm the transaction `type` literal against `api/schemas.py` and verify with `npm run build` (typecheck passes)
- [x] 1.2 Add an exported `syncMessage(result)` helper returning "Synced N new transaction(s)" with the "; M email(s) could not be parsed" suffix, counting only transaction results; verify with the unit tests in 1.3
- [x] 1.3 Add tests in `ui/src/lib/transactions.test.ts` for 0, 1 and many transactions, failed emails (singular and plural), and position summaries not being counted; verify `npm test` passes

## 2. Transactions page

- [x] 2.1 Add `syncing` state and a `sync` handler in `ui/src/components/TransactionsPage.tsx` that calls `syncTransactions()`, then reloads transactions and categories without changing `status`, maps `ApiError` 409 to "A sync is already in progress.", shows "Could not sync transactions." for other failures and "Synced, but the list could not be refreshed." if only the reload fails, and always clears `syncing`; verify by simulating each outcome in the browser
- [x] 2.2 Add the "Sync Transactions" outline button with a `RefreshCw` icon (spinning, label "Syncing…", disabled while in flight) next to "Add transaction" in the header; verify it renders and a double click sends one request
- [x] 2.3 Verify a sync leaves the open panel, tab, filters, sort, page size and selection untouched and shows no skeleton
- [x] 2.4 Add a close (x) control on the right of the sync success notice (other notices unchanged); verify by clicking it in the browser

## 3. Verification

- [x] 3.1 Run `npm test`, the lint command and `npm run build` in `ui/`, and confirm all pass
- [x] 3.2 Manually run API and UI and check: pending emails give a notice and new rows; empty mailbox gives "Synced 0 new transactions"; API stopped gives the error notice and an enabled button
