## Context

The UI is React 19 + Tailwind + shadcn, with hash routing in `ui/src/lib/route.ts`, plain `fetch` helpers in `ui/src/lib/*`, and `recharts` already used by `GrowthChart.tsx`. The Dashboard sidebar entry is an inert placeholder (`AppSidebar.tsx`). `TransactionsPage` owns all transaction editing (patch with undo toasts, mark reviewed, delete, split, unlink, new category) and renders `EditPanel` inside a `Sheet`; `GET /transactions` returns the whole list and `GET /recurring?month=` returns the month's occurrences, a `summary.expected_in` total, and the API's `today`. The visual design and behavior are the approved mockup; see proposal.md for scope and the specs for requirements.

## Goals / Non-Goals

**Goals:**
- Build the page from existing endpoints with no backend change.
- Keep every calculation in a pure, unit-tested module, separate from rendering.
- Reuse the Transactions page's edit behavior rather than copy it.
- Make each chart readable without color, hover or a mouse.

**Non-Goals:**
- Server-side aggregation endpoints, caching or pagination.
- Choosing a month other than the current one, or a date-range control.
- Content for the reserved sixth card.
- Budgets, goals or income that is not in a recurring rule: expected income is exactly what the Recurring page reports.

## Decisions

**1. Compute everything in the browser from three existing calls.**
The page calls `fetchTransactions()`, `fetchRecurring(currentMonth)` and `fetchCategories()` together. *Alternative:* new aggregation endpoints (spend by day, by category). They would be cheaper for large histories, but every card then needs API, schema and test work for numbers that are a few lines of arithmetic over data the UI already holds, and the review card and edit panel need the full transaction objects anyway. The cost is loading the whole list, which the Transactions page already does.

**2. "Today" and the month come from `GET /recurring`.**
The current month is the month of the response's `today`, requested first by the browser's date and corrected if the API's `today` falls in another month. This keeps the highlight, the expected income and the spend window consistent with the Recurring page and lets e2e tests pin the date through the API's clock (`CHEDDAR_TODAY`). Dates stay as `YYYY-MM-DD` strings throughout (compared as strings, split by day), so there is no time-zone drift.

**3. `lib/dashboard.ts` holds the math; components only draw.**
Pure functions over `Transaction[]`: `monthWindow(today)`, `cumulativeSpend(list, month, throughDay)`, `pacePoints(expectedIn, daysInMonth)`, `paceStatus(spend, pace)` (`ok` ≤ 1, `warn` ≤ 1.1, `over`), `compareAt(cur, prev, day)`, `topCategories(list, month, throughDay, n)`, `cashFlowDays(list, month, throughDay)` and `reviewQueue(list, n)`. Spend is the sum of `magnitude` for active transactions whose `direction` is expense, dated in the window; income likewise. These reuse `direction`, `magnitude` and the date helpers in `transactions.ts` (exporting the small ones that are private today, such as `addDays` and `lastDayOfMonth`). *Alternative:* compute inside each card; rejected because the three spend-based cards must agree on what "spend" means and the thresholds must be unit-testable.

**4. Charts: `recharts`, as `GrowthChart` already does; top categories as plain markup.**
The two line charts and the waterfall are recharts charts inside `ResponsiveContainer`, sharing a small set of axis, grid and tooltip pieces in `components/dashboard/`. `lib/dashboard.ts` supplies the numbers.
- *Monthly spending:* a `ComposedChart` with one `Line` per day-segment, colored by the status of the day it ends on; a dashed `pace` line; a dotted `ReferenceLine` at expected income; and an invisible `spend` line that carries the hover dot, colored by that day's status.
- *Month comparison:* a `LineChart` with last month's full line, this month's line ending at today, and a labelled `ReferenceDot` at last month's total.
- *Cash flow:* a `BarChart` whose single `Bar` takes a `[low, high]` range per day (floating bars), `Cell` colors for up and down, a `ReferenceLine` at zero and one `ReferenceLine` segment per day as the connector. There is no total bar.
- *Top categories:* five rows of label, bar and value built from `div`s with percent widths, so it reads as text and needs no chart library; the largest bar fills about 92% of the track.
The tooltip is a custom `content` component styled like `GrowthChart`'s dark tooltip; each is exported and unit tested on its own. In jsdom `ResponsiveContainer` renders nothing, so component tests give it a fixed size and hovering is covered by Playwright.

**5. Status and series colors are tokens.**
Green, amber and red reuse the existing `gain`, `status-pending-line` and `loss` tokens (checked for 3:1 against the card background for lines). The two comparison lines use the foreground brown and a new muted `--chart-muted` token. Spend over pace is also stated in words in the tooltip and the chart summary.

**6. Accessibility: a text summary and a hidden table per chart.**
Each chart's container is `role="img"` with an `aria-label` summary built by the same functions as the visuals, followed by a visually hidden `<table>` of the plotted values by day. The categories card is already a labelled list of names and amounts, which serves as its text form. Pointer-only tooltips are therefore not the only way to read a value. The review rows are real `<button>`s and "View all" a real link.

**7. Extract transaction editing into a hook shared with the Transactions page.**
The patch/undo/review/delete/split/unlink/new-category logic in `TransactionsPage` moves into `useTransactionEditing(transactions, setTransactions)`, returning the handlers and the props `EditPanel` needs. `TransactionsPage` calls it unchanged in behavior; `DashboardPage` calls it and renders the same `Sheet` + `EditPanel`. *Alternatives:* (a) navigate to `#transactions?open=<id>` instead of editing in place, which leaves the page the user was on and was rejected in the mockup review; (b) copy the logic, which would drift. The extraction is a refactor guarded by the existing `TransactionsPage`, `TransactionPanel` and e2e tests, which must pass before the Dashboard is built on it.

**8. `tab=review` is read once, like `open`.**
`route.ts` gains `tabFromHash(hash)` returning `'review' | null`. `TransactionsPage` applies it on load: the Needs review tab and the All time date range, because its default range is the last 30 days and would hide older unreviewed items that the Dashboard's count includes. Unknown values are ignored.

**9. Routing and layout.**
`Route` gains `'dashboard'`; `parseRoute` falls back to `'dashboard'` for no hash or an unknown one, and Investments is reached at `#investments`. Tests that assumed the old default (`route.test.ts`, the navigation e2e spec, and any e2e page object that relies on the bare URL to reach Investments) are updated to use `#investments` explicitly. The Dashboard uses the wide container (as Transactions) so two chart cards fit side by side. The grid is `grid-template-columns: repeat(auto-fit, minmax(440px, 1fr))` so it falls to one column on narrow screens. The sixth card is an empty, decorative, dashed card that holds the layout until a feature fills it.

**10. Loading and errors are page-level.**
One `status` (loading, ready, error) covers the three requests, with skeleton cards of the final size, and an error with Retry that keeps the last data. Splitting the status per card was rejected: the cards share their data and a partial dashboard would give wrong totals.

## Risks / Trade-offs

- [Existing bookmarks to the bare URL now land on Dashboard, and tests that open the bare URL expecting Investments break] → `#investments` still works; update those tests in the routing task and run the full e2e suite.
- [Loading the whole transaction list grows with history] → Same as the Transactions page today; if it becomes slow, add server-side date filters to `GET /transactions` use (the endpoint already supports `start_date` and `end_date`) for the chart data and keep a separate unreviewed request.
- [A straight-line pace turns red early in the month when a large bill such as rent posts on the 1st] → Accepted for this version and stated in the specs; a later change can count fixed recurring bills at their due dates.
- [Expected income counts every income occurrence of the month, including ones not yet arrived, and is zero when no income is recurring] → Matches the Recurring page; the no-expected-income state is specified instead of showing a misleading pace.
- [The shared editing hook changes working code] → Extract first, in its own commit-sized task, with the existing tests green before the Dashboard uses it.
- [recharts per-segment coloring and floating bars need workarounds] → Segments are separate `Line`s fed by a pure `segments()` function and floating bars use range values, both unit tested; jsdom cannot hover a chart, so tooltips are tested as components and hover is covered by Playwright.
- [Tooltips are hover-first] → Tap also selects a day, and the hidden tables carry the same numbers.
- [The browser's date and the API's `today` can differ near midnight or under a pinned clock] → The API's `today` wins, as on the Recurring page.

## Open Questions

- What the sixth card should show.
