## Context

See proposal.md for motivation. Transactions live in one SQLite table (`api/db.py`); manual ones have no source email. `PATCH` stores merchant, amount and date as overrides beside the parsed originals, and `POST /transactions` creates manual rows. The detail panel (`TransactionPanel.tsx`) saves each field immediately through `patchOne` in `TransactionsPage.tsx`, and undo is done by re-sending inverse patches or restoring deleted ids. Amounts are signed decimal strings, negative for expenses.

## Goals / Non-Goals

**Goals:**
- One atomic backend call that performs the whole split.
- A split view that makes it hard to submit parts that do not add up.
- Undo that works with the existing delete, restore and patch endpoints.

**Non-Goals:**
- Merging a split back, or editing a split as a group.
- Splitting across accounts or splitting deleted transactions.

## Decisions

**One endpoint, `POST /transactions/{id}/split`.** The client could instead patch part 1 and call `POST /transactions` for the rest, but a failure midway would leave a half-split transaction and the amounts could be left unbalanced. A single call lets the server check the sum and write everything in one SQLite transaction (all-or-nothing, as for other saves).

**Part 1 is an update, not a replacement.** The existing row keeps its id, source email and account, so the link to the parsed email is preserved and the user's own description ("part 1 updates it") holds. Its original merchant and amount are untouched, so "Restore original" still shows what the email said. The alternative, soft-deleting the original and creating every part, was rejected because it loses the source email link on the parts.

**New parts mirror manual transactions.** They have no source email, take `original_merchant`/`original_amount`/timestamp from the part (as `create_transaction` does), copy the parent's account names, and need review. This reuses existing storage with no new "kind" of row.

**`split_group_id` is a nullable UUID text column, reported only while two or more active rows share it.** Computing visibility in the query means Undo needs no new endpoint or way to clear the column: soft-deleting the new parts and patching part 1 back leaves a lone row that is no longer shown as split, and a restore brings the icon back. The alternative of letting `PATCH` clear the id was rejected as it widens the editing API for one use. The column is added through the existing in-place upgrade path.

**Sum check uses Decimal on signed amounts.** It compares against the current effective amount (`COALESCE(amount, original_amount)`), with exact equality. Parts may mix types, since signed amounts are what must add up. The UI only enables submit on exact equality, computed in integer cents; the server is the authority.

**Responses return every part in request order**, so the page can replace part 1 and append the others without refetching the list.

**Frontend: the split view is local state of the Edit panel.** It reuses `Field`, `TypeToggle`, `CategoryPicker`, `TagEditor`, `parseAmount`, `storedAmount` and `categoriesFor`, and uses plain component state rather than the per-field autosave of the detail panel, because nothing may be saved until the parts balance. `TransactionsPage` gets a `splitOne` handler modelled on `patchOne`, with Undo that deletes the new rows and patches part 1 back to its pre-split values.

## Risks / Trade-offs

- [Undo is several calls and could partly fail] → run the new-part deletes first, then the patch; a failure shows the existing error notice and the user can fix the rows by hand.
- [Part 1 keeps its review status while the new parts need review] → intended; a reviewed transaction was already checked, and the new parts are the user's fresh decisions to review.
- [New parts show as `manual`, so Source says "Added manually"] → accepted for now; they have no email to show.
- [A long split view in a narrow sheet] → the sheet already scrolls; the submit row is sticky.

## Migration Plan

The column is added automatically when an existing database is opened and all current rows get no split group. Rolling back the code leaves an unused nullable column.
