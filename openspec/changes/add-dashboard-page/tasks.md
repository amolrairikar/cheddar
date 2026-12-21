## 1. Extract shared transaction editing (refactor, no behavior change)

- [x] 1.1 Move the patch, undo, mark-reviewed, delete, split, unlink and new-category logic from `TransactionsPage.tsx` into a `useTransactionEditing(transactions, setTransactions)` hook in `ui/src/hooks/`, returning the handlers and the props `EditPanel` needs; verify `npm run lint`, `npm run build` and the existing `TransactionsPage`, `TransactionPanel` and `TransactionsTable` tests pass unchanged
- [x] 1.2 Add a hook test that covers patch success and failure (toast, no change on failure), mark reviewed, delete with undo, and a patch that changes a recurrence reloading the list; verify the test passes

## 2. Routing and the review deep link

- [x] 2.1 Add `'dashboard'` to `Route`, parse `#dashboard`, make no hash or an unknown hash resolve to `'dashboard'` (Investments only at `#investments`), and add `tabFromHash` returning `'review'` for `tab=review` and `null` otherwise in `ui/src/lib/route.ts`; verify `route.test.ts` is updated and covers `''`, `#`, `#dashboard`, `#dashboard?x=1`, `#investments`, `#nowhere`, `#transactions?tab=review`, `#transactions?tab=nowhere` and `#transactions?open=12&tab=review`
- [x] 2.2 Make the sidebar Dashboard entry a link to `#dashboard` marked `aria-current` when shown, and add the page to `App.tsx` using the wide container and as the fallback page; verify an `AppSidebar` component test for the link and current marking, and that the Investments entry is current only at `#investments`
- [x] 2.3 Make `TransactionsPage` open on Needs review with the All time range when the hash has `tab=review`, ignoring unknown values; verify component tests for `tab=review`, an unknown tab, and `tab=review` together with `open=<id>`
- [x] 2.4 Update the existing tests that assume Investments is the default (`ui/e2e/navigation.spec.ts` default and unknown-hash cases, and any e2e page object or spec that reaches Investments through the bare URL) to expect Dashboard or to open `#investments`; verify `npm test` and the navigation e2e specs pass

## 3. Dashboard calculations

- [x] 3.1 Add `ui/src/lib/dashboard.ts` with `monthWindow`, `cumulativeSpend` and `pacePoints`; verify unit tests for a 28, 30 and 31-day month, deleted and income transactions being ignored, days with no spend carrying the total forward, and pace on day D of N
- [x] 3.2 Add `paceStatus` (ok at or below 1, warn above 1 up to 1.1, over beyond) and `segments` that splits the spend line into one segment per day colored by the status of the day it ends on; verify unit tests at the boundaries 1.0, 1.0001, 1.1 and 1.1001 and that adjacent segments share their boundary day
- [x] 3.3 Add `compareAt` (previous month's spend through the same day, or its last day when shorter) and the tooltip rows for both months with dashes for missing days; verify unit tests for Dec 21 vs Nov 21, day 31 against a 30-day month, March 31 against February, and a day after today
- [x] 3.4 Add `topCategories` (top five by spend, Uncategorized grouped, share of total, fewer than five, none) and `reviewQueue` (five most recent unreviewed active transactions, date then id descending, with the total count); verify unit tests for ordering, ties, grouping, deleted transactions and the empty cases
- [x] 3.5 Add `cashFlowDays` (per-day income, expenses, running total, and floating-bar low and high) and the axis bounds helper; verify unit tests for the payday example in the spec, a negative running total, days with no transactions, and axis ticks that include zero

## 4. Styling tokens

- [x] 4.1 Add `--chart-muted` and any chart tokens to `ui/src/index.css` and the Tailwind theme, reusing `gain`, `status-pending-line` and `loss` for the pace colors; verify with the existing `statusTokens` test pattern that each line color meets 3:1 on the card background and each text color 4.5:1

## 5. Dashboard page and cards

- [x] 5.1 Build `DashboardPage` with the data loading (transactions, `fetchRecurring` for the API's `today` month, categories), the loading skeletons, the error state with Retry that keeps the last data, and the six-card responsive grid with the empty reserved card; verify component tests with mocked fetches for loading, ready, error then retry, and the card order
- [x] 5.2 Build the Monthly spending card (figure and text, recharts chart with the three colored segments, dashed pace line, dotted expected-income line, tooltip, no-expected-income state, summary and hidden table); verify component tests for the figure text, tooltip content for a past day, a future day and an over-pace day, the no-expected-income state, and the hidden table values
- [x] 5.3 Build the This month vs. last month card (figure and text, two lines, end label, tooltip with dashes, summary and hidden table); verify component tests for the header text, the two-line tooltip, a day the previous month lacks and a day after today
- [x] 5.4 Build the Transactions to review card (rows with dot, Review label, meta and signed amount, "View all" link to `#transactions?tab=review`, empty state) and open `EditPanel` in a `Sheet` through the shared hook; verify component tests for the five most recent, the count text, the link href, opening the panel without changing the hash, marking reviewed and deleting removing the row and lowering the count, a category change updating the row, and the empty state
- [x] 5.5 Build the Top spending categories card (CSS bars, category colors, tooltip, empty state, hidden table); verify component tests for ordering, the Uncategorized bar, fewer than five categories, the tooltip text and the empty state
- [x] 5.6 Build the Cash flow card (floating bars colored by direction, connectors, zero line, tooltip, summary and hidden table, no total bar); verify component tests for the payday and negative-day examples, the tooltip text, and that no total bar is rendered

## 6. End to end and wrap-up

- [x] 6.1 Extend `ui/e2e` seed data, mocks and a page object for the Dashboard with the API's date pinned (including recurring income, expenses in both months, and unreviewed transactions); add Playwright specs: the six cards render, hovering a day shows the Monthly spending tooltip, "View all" lands on Transactions with Needs review selected and All time, opening a row edits in place and marking it reviewed updates the card and count, and a narrow viewport stacks the cards
- [x] 6.2 Add the Dashboard to the accessibility e2e spec (page, with the edit panel open, and with a day hovered); verify there are no axe violations
- [x] 6.3 Run `npm run lint`, `npm run build`, `npm test` and `npm run e2e` in `ui/`, and check the page in a browser against the mockup (all five cards, scenario colors by changing seed spend, the panel, narrow width); verify everything passes and note any deviations
