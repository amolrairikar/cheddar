## Why

Marking a reimbursement as an expense shows it as a negative amount, and Dashboard and Reports add it to spending. A $50 reimbursement raises spend by $50 when it should lower it by $50.

## What Changes

- An Expense with a positive amount is a **refund**: it shows as `+$X` in green, and sorting and day nets treat it as money in.
- Dashboard and Reports net refunds against spending, per category, day and month.
- Editing a refund's amount keeps it positive, and a refund can be split.
- Stored data and the API are unchanged. Existing positive-amount expenses are reinterpreted as refunds.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-transactions`: amount display, amount saving and splitting for refunds.
- `ui-dashboard`: spend, top categories and cash flow are net of refunds.
- `ui-reports`: treemap, drawer, cash flow chart and diagram are net of refunds.

## Impact

`ui/src` only: `lib/transactions.ts`, `lib/dashboard.ts`, `lib/reports.ts`, the transaction table and panel, the chart components, and their unit and end-to-end tests. No API or database change.
