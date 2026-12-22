## Context

The API stores a signed `amount` and an optional `transaction_type`; changing the type does not change the amount. The UI takes direction from the type and discards the sign (`magnitude`). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:** one definition of signed value in the UI, used by display and every total.

**Non-Goals:**
- Changing the API, database or stored amounts.
- Changing Income handling: income is still shown and counted by magnitude, whatever its sign.
- Entering a refund directly in the Add form (add it as Income, then switch it to Expense).
- Changing recurring matching, which compares magnitudes, so a refund can still match a recurring expense.

## Decisions

- **The stored sign marks a refund.** `signedValue` returns the stored amount for expenses and the magnitude for income. Totals for expenses sum `-signedValue`. Alternative: a new "Refund" type, rejected because it needs a schema and API change for information the sign already carries.
- **Net within the assigned category**, not against the original purchase, which would need linking transactions.
- **Non-positive categories are dropped from the treemap and top categories**, since a bar or tile cannot show a negative size. Month and period nets still include them, so the visible categories can sum to more than the net.
- **In the Sankey a net-refunded category becomes a source**, which keeps the flows balanced. Alternative: omit it, rejected because "Saved" would then not match the other flows.
- **Split parts take their sign from the original**: expense parts of a refund are positive, otherwise negative as today.

## Risks / Trade-offs

- [Existing expenses stored positive, by the API, a rule, or a corrected Income type, become refunds] → Before release, list them with `SELECT * FROM transactions WHERE deleted_at IS NULL AND transaction_type = 'Expense' AND CAST(COALESCE(amount, original_amount) AS REAL) > 0` and fix any that are purchases.
- [A genuine purchase recorded as Income cannot be turned into a negative expense by switching type] → Delete and add it again. A sign control can follow if this comes up.
- [Cumulative spend and axes can go below zero] → Covered by tests for the chart axes.
