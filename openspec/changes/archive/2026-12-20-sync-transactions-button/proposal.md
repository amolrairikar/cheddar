## Why

New transactions only arrive when something calls `POST /refresh`, and the UI has no way to do that. Users have to call the API by hand and reload the page to see new transactions. A button on the Transactions page closes that gap.

## What Changes

- The Transactions page header gains a "Sync Transactions" button next to "Add transaction". It calls `POST /refresh`.
- While a sync is in flight the button is disabled and shows a spinner and "Syncing…", so a second sync cannot start from the page.
- On success a notice reports how many transactions were synced (and how many emails failed, if any), and the page reloads its transactions and categories in the background, without the loading skeleton. This is a deliberate exception to "data loaded once".
- A 409 response shows "A sync is already in progress."; any other failure shows "Could not sync transactions." and leaves the list as it was.
- No API changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-transactions`: the "Transactions page" requirement now includes the Sync Transactions button and allows a reload after a sync; a new "Sync transactions" requirement describes the behavior.

## Impact

- Code: `ui/src/components/TransactionsPage.tsx`, `ui/src/lib/transactions.ts` (new `syncTransactions` call and message helper).
- Tests: `ui/src/lib/transactions.test.ts`.
- API: none; uses the existing `POST /refresh` (already permitted by CORS).
