## Why

The sidebar's Dashboard entry is a placeholder, so the app has no at-a-glance answer to "how is this month going?". Users want to see whether they are on pace against the income they expect, how this month compares with last, what still needs review, and where the money goes. This change builds that page on data the API already serves, following the approved mockup (https://claude.ai/artifact/9UNajKQaFPRhnmcWJLtxGh).

## What Changes

- **Dashboard page:** a new `#dashboard` page of six cards in a 2×3 grid (one column on narrow screens):
  - **Monthly spending** (row 1, left): cumulative expense spend for the current month against a straight-line pace of the month's expected income (from recurring income), a dotted expected-income line, and a spend line whose color changes by how far over pace it is (green up to pace, amber up to 10% over, red beyond). Hover shows date, spent, pace and the difference.
  - **This month vs. last month** (row 1, right): two cumulative spend lines by day of month, with a header figure comparing spend so far to last month at the same day.
  - **Transactions to review** (row 2, left): the five most recent unreviewed transactions with a "View all" link to the Transactions page's Needs review tab; activating a row opens the Edit Transaction panel in place.
  - **Top spending categories** (row 2, right): a horizontal bar chart of the five categories with the most spend this month.
  - **Cash flow** (row 3, left): a waterfall of daily net cash flow (income minus expenses) with a running total.
  - Row 3, right: an empty placeholder card, reserved for a later change.
- **Routing:** `#dashboard` is a page and the sidebar Dashboard entry becomes a link to it. **BREAKING:** Dashboard becomes the default page, shown when the address has no hash or an unknown one, in place of Investments, which stays reachable at `#investments`. The Transactions page accepts `tab=review` in its hash query to open on the Needs review tab.
- **Shared edit panel:** the transaction edit behavior in `TransactionsPage` (patch, review, delete, split, undo toasts, categories) is extracted so the Dashboard can open the same panel without duplicating it.
- No API changes: the page is computed in the browser from `GET /transactions`, `GET /recurring` and `GET /categories`.

## Capabilities

### New Capabilities
- `ui-dashboard`: the Dashboard page: layout, the five cards and their calculations, hover details, status-by-color rules with non-color cues, in-place transaction editing, loading, empty and error states, accessibility.

### Modified Capabilities
- `ui-app`: page routing gains `#dashboard`, the sidebar Dashboard entry is no longer a placeholder, and Dashboard replaces Investments as the default page (the project scaffold's dev-server scenario follows).
- `ui-investments`: the Investments page is no longer the default page; it is served at `#investments` only.
- `ui-transactions`: the Transactions page honors `tab=review` in the hash query.

## Impact

- `ui/src`: new `lib/dashboard.ts` (month math, pace, series, top categories, waterfall, status helpers), `components/DashboardPage.tsx` and one component per card, a shared transaction-editing hook extracted from `TransactionsPage.tsx`, `lib/route.ts` (default route), `AppSidebar.tsx`, `App.tsx`.
- Tests: unit tests for the calculations, component tests per card, Playwright specs and mocks under `ui/e2e`; existing route, sidebar and navigation tests that assume Investments is the default are updated.
- No new dependencies (charts use the existing `recharts`).
- No API, database or schema changes.
