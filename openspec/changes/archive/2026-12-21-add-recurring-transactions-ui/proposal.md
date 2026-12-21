## Why

Users want to mark a transaction as recurring from its detail panel and see, on a calendar, which recurring bills and paychecks arrived on time, are late, or are still to come. The backend change `add-recurring-transactions-api` provides the rule, the linking of matching transactions, and the monthly occurrence data; this change builds the screens on top of it, following the approved mockup (https://claude.ai/artifact/Udf6W9F3iLWjZUgTLpVBo5).

## What Changes

- **Edit panel:** a new Recurring section in the transaction detail panel with an on/off switch, preset frequencies (weekly, every 2 weeks, monthly, quarterly, every 6 months, yearly), a custom builder (every N days/weeks/months/years, or the Nth/last weekday of each month), end options (never, on a date, after N), an optional exact amount (`Any amount | Exact amount`), a plain-language summary with the next three dates, and the list of past transactions that belong to it, each with an Unlink button.
- **Transactions table:** a repeat icon on every transaction that is part of a recurring transaction.
- **Recurring page:** a new sidebar entry and `#recurring` page with a month calendar (previous, next, Today), a List view toggle, summary cards (on time, late, pending, expected out and in), status chips that use an icon and text as well as color, a detail card for the selected occurrence, and an empty state.
- **Routing:** `#recurring` page, and a hash query (`#transactions?open=<id>`) so the Recurring page can open a transaction in the Transactions page.

## Capabilities

### New Capabilities
- `ui-recurring`: the Recurring page: calendar and list views, month navigation, summary cards, status display, occurrence detail, loading, empty and error states, accessibility.

### Modified Capabilities
- `ui-app`: page routing gains `#recurring`, the sidebar Recurring entry, and the `?open=<id>` hash query.
- `ui-transactions`: the detail panel gains the Recurring section and the unlink control, and the table gains the recurring indicator.

## Impact

- `ui/src`: new `lib/recurring.ts` (types, API calls, schedule preview, status helpers), `components/RecurringPage.tsx` and children, a `RecurrenceSection` in `TransactionPanel.tsx`, `lib/transactions.ts` (new item fields and patch fields), `lib/route.ts`, `AppSidebar.tsx`, `App.tsx`, `TransactionsTable.tsx`.
- Tests: unit and component tests alongside the code, plus Playwright specs and mocks under `ui/e2e`.
- No new dependencies.
- **Depends on** `add-recurring-transactions-api` (its `recurrence` and `recurring_transaction_id` fields and `GET /recurring`); it must be implemented first.
