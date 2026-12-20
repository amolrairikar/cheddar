## Context

The Transactions page loads transactions and categories in one effect keyed on an `attempt` counter, and drives a `status` of loading, error or ready (`ui/src/components/TransactionsPage.tsx`). API calls go through the shared `request()` helper in `ui/src/lib/transactions.ts`, which throws `ApiError` with the HTTP status. `POST /refresh` already exists, returns `parsed_count`, `failed_count` and typed `parsed` items, answers 409 while another refresh runs, and is allowed by CORS. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One button that syncs and then shows the new data without disturbing the user's view.

**Non-Goals:**
- Any API change, polling, or automatic sync on page open.
- Syncing from the Investments page.

## Decisions

- **Reload separately from the initial load.** After a successful sync the handler calls `fetchTransactions()` and `fetchCategories()` directly and sets state, rather than bumping `attempt`. Bumping `attempt` would require setting `status` to loading, which swaps the table for a skeleton and is what the spec forbids. Alternative: reuse `retry()` — rejected for that reason.
- **Count transactions only in the notice.** `/refresh` also saves position summaries. The notice counts `parsed` items whose `result.type` is a transaction, so "new transactions" is accurate. The type literal is checked against `api/schemas.py` during implementation. Failed emails come from `failed_count`.
- **Message text in a pure helper** (`syncMessage`) in `lib/transactions.ts`, so pluralization and the failed-email suffix are unit-tested without rendering the page.
- **In-flight guard is component state** (`syncing`), disabling the button. The server's 409 covers other tabs and clients, and is mapped to its own notice.
- **Reload failure after a successful sync** is not reported as a sync failure. The sync did succeed, so a failed reload shows "Synced, but the list could not be refreshed." and leaves the old list. This case does not need its own spec scenario.
- **Notice uses the existing `notify`/`toast.error` helpers**, with no Undo action.

## Risks / Trade-offs

- [Sync can take a while on a large mailbox] → the button stays disabled with a spinner; no timeout is added in the UI.
- [Reload replaces `transactions` while the user has unsaved edits in the panel] → the panel's draft state lives in the panel component and edit panels resolve their transaction by id, so drafts survive; a transaction deleted elsewhere would close naturally as it does today.
- [Optimistic local changes racing the reload] → edits are saved to the server before they appear locally, so the reloaded list already contains them.
