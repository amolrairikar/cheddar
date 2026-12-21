## Why

One charge often covers several purchases, such as a grocery receipt that mixes food, household items and alcohol. Today a transaction can only carry one category, merchant and set of tags, so users cannot record where the money actually went.

## What Changes

- Add `POST /transactions/{id}/split`, which turns one active transaction into 2 to 20 transactions, each with its own merchant, amount, date, type, category, tags and notes. The amounts must add up to the original's amount.
- The first part updates the existing transaction, which keeps its id, source email and account. The other parts are created as new transactions on the same account that need review.
- All parts of a split share a new `split_group_id`, which list and update items now report (`null` when never split).
- The split is atomic: either every part is saved or nothing changes.
- The Edit panel gains a "Split transaction" button that opens a split view with an allocation meter, "Split evenly", "Add part" and a card per part. The submit button stays disabled until the parts add up. A successful split shows a notice with Undo.
- The transactions table shows the split icon on transactions that belong to a split.
- Out of scope: merging a split back into one transaction.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `transaction-api`: new split endpoint with its validation and errors; transaction items gain `split_group_id`.
- `persistence`: transactions can store a split group id; existing databases are upgraded in place.
- `ui-transactions`: split view in the Edit panel, an Undo for a split, and a split icon in the table.

## Impact

- Code: `api/db.py`, `api/schemas.py`, `api/routers/transactions.py`; `ui/src/lib/transactions.ts`, `ui/src/components/TransactionPanel.tsx`, `TransactionsPage.tsx`, `TransactionsTable.tsx`; API tests and Playwright specs.
- Data: one new nullable column on `transactions`, added automatically to existing databases.
- API: additive and backward compatible. No new dependencies.
- Design mock: https://claude.ai/artifact/87MSwjUZtV1ynTTNVRKppc
