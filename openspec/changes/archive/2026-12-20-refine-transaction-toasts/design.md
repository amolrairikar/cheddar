## Context

Notices come from Sonner. `notify()` in `TransactionsPage.tsx` wraps `toast()`; `setReviewed` calls `patchOne` with a message, which always notifies with Undo. The close button style is set in `ui/src/components/ui/sonner.tsx` and currently offsets it outside the top-right corner (`translate-x-1/3 -translate-y-1/3`).

## Goals / Non-Goals

**Goals:**
- Close control fully inside the notice, right side.
- No notice on a successful single review toggle.

**Non-Goals:**
- Changing bulk review, other edit or delete notices, or error notices.

## Decisions

- **Close button**: override Sonner's close button classes so it is positioned inside the notice (right-aligned, vertically centered or top-right with padding) with no outward translate, and ensure the notice has padding so text does not run under it. Alternative of dropping the close button was rejected; the spec requires it.
- **Review toggle**: give `patchOne` a way to skip the notice (e.g. a `silent` option); `setReviewed` and `markReviewed` use it. Failure still shows the error notice. Alternative of deleting `patchOne`'s notice for everything was rejected since panel edits still need Undo.
- **Assumption**: "marked reviewed/unreviewed" means the single-transaction toggle. The bulk "Mark reviewed" notice stays because it reports success/failure counts.

## Risks / Trade-offs

- A single review toggle loses its Undo; the user can toggle again.
- Existing e2e tests that expect a notice after a single toggle must be updated.
