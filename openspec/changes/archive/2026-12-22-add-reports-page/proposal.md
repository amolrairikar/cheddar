## Why

The app has no way to slice income and spending by category or to see where money flows over several months. A clickable prototype of a Reports page has been iterated on and agreed, and this change builds it.

## What Changes

- A new Reports page at `#reports`, with a sidebar entry after Recurring.
- Three tabs: Income, Spending (shown first on opening) and Cash Flow.
- Income and Spending: a category treemap for a chosen period, and a category drawer with a 12-month bar chart, all-time metrics, recent transactions and in-place editing.
- Cash Flow: a monthly income, expense and net chart, and a Sankey diagram from income categories to expense categories, over the last 3, 6 or 12 months.

## Capabilities

### New Capabilities
- `ui-reports`: the Reports page, its tabs, charts and category drawer.

### Modified Capabilities
- `ui-app`: page routing and the sidebar gain the Reports page.

## Impact

Frontend only (`ui/`). Uses the existing `GET /transactions` and `GET /categories` and the existing edit panel. No API, database or dependency changes; the charts use the Recharts library already installed.
