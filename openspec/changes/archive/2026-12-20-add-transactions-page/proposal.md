## Why

The API can now list, create, edit, review, delete and restore transactions and manage categories, but the UI still has only the Investments page and an inert Transactions link. Parsed emails produce transactions that nobody has checked or categorized, so the app needs a page to work through them: find what needs review, categorize it, tag and annotate it, and correct mistakes. The look and behavior were agreed in an interactive prototype (https://claude.ai/artifact/8kCiuTR6fTBCYhie8dVLHK, which may no longer open); the specs in this change record everything that was agreed.

## What Changes

- New **Transactions page** at `#transactions`, reachable from the sidebar:
  - Tabs for Needs review, Reviewed and All, each with a live count.
  - Search, a date-range picker (defaults to the last 30 days), category, account, tag and income/expense filters, with removable filter chips.
  - A table grouped by day with category pills, tags, signed amounts, sorting and pagination, all done in the browser over one fetch.
  - A review-status dot on every row, and selection with bulk actions (mark reviewed, set category, add tag, delete).
  - A detail panel for editing a transaction (merchant, amount, date, type, category, tags, notes, restore original, mark reviewed, delete) that is also the form for adding a transaction by hand.
  - Undo toasts for edits, deletes and adds, loading, error and empty states.
- **Minimal hash routing** between the Investments and Transactions pages. The sidebar marks the page you are on and its entries become real links.
- A **wider content area** for the Transactions page.
- New shadcn components: checkbox, select, popover, calendar (range), badge, tabs and textarea.
- Out of scope: splitting transactions, summary tiles, server-side search or paging, a Dashboard page, and any API change.

## Capabilities

### New Capabilities

- `ui-transactions`: the Transactions page, its filters, table, panel, bulk actions and undo.

### Modified Capabilities

- `ui-app`: the app now has two pages selected by the URL hash.
- `ui-investments`: the Investments page is shown at its own route and the navigation marks the current page instead of always marking Investments.

## Impact

- Code: `ui/src/App.tsx`, `ui/src/components/AppSidebar.tsx`, new `ui/src/lib/transactions.ts` (and tests), new `ui/src/components/` files for the page, toolbar, table, panel and date picker, new `ui/src/components/ui/` files from the shadcn CLI.
- Dependencies: `react-day-picker` (through the calendar component) and whatever the other shadcn components pull in from the existing `radix-ui`/`@base-ui/react` setup.
- API: none. Uses `GET`/`POST`/`PATCH`/`DELETE /transactions`, `POST /transactions/restore` and `GET`/`POST /categories` as they are.
