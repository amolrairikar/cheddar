## Why

Two rough edges on the Transactions page notices: the close (x) on the sync notice sticks out past the corner of the notice instead of sitting inside it, and every single review toggle pops up a notice that adds nothing, because the row already changes visibly.

## What Changes

- The close (x) control on the sync notice sits inside the notice's rectangle, on its right side, instead of straddling its corner.
- Marking one transaction reviewed or unreviewed (row dot or detail panel) no longer shows a notice, and so no Undo for it.
- Bulk "Mark reviewed" keeps its notice (`Marked N as reviewed`), since it reports how many succeeded and failed.
- Failure notices for review toggles are unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities
- `ui-transactions`: the "Sync transactions" requirement now says the close control sits inside the notice; the "Undo" requirement no longer covers marking a single transaction reviewed/unreviewed.

## Impact

- `ui/src/components/ui/sonner.tsx` (close button positioning), `ui/src/components/TransactionsPage.tsx` (review toggle notices).
- Playwright e2e tests in `ui/e2e/` that expect a notice or Undo after a single review toggle.
