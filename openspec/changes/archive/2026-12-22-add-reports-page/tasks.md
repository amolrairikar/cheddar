## 1. Data

- [x] 1.1 Add `ui/src/lib/reports.ts` (category totals per period, 12-month series, category stats, recent 20, monthly cash flow, Sankey data, label fit and label color) and verify `lib/reports.test.ts` covers period boundaries, future-dated and uncategorized transactions, empty data, a year boundary, surplus and shortfall

## 2. Page

- [x] 2.1 Add the `reports` route, sidebar entry and uncapped page width, and verify the route and sidebar tests
- [x] 2.2 Add `components/ReportsPage.tsx` with loading and error states and the three tabs, and verify with `ReportsPage.test.tsx`
- [x] 2.3 Add the category treemap tab (period select, tooltip, keyboard, empty state, screen-reader table) and verify in component tests
- [x] 2.4 Add the category drawer with `EditPanel` and Back, and verify editing, moving and deleting a transaction in component tests
- [x] 2.5 Add the cash flow chart and Sankey with the month select and screen-reader tables, and verify in component tests

## 3. Verification

- [x] 3.1 Add `e2e/reports.spec.ts` and `e2e/pages/reports.ts`, extend the sidebar, navigation and axe tests, and verify `npm run e2e` passes
- [x] 3.2 Verify `npm run lint`, `npm run build` and `npm test` pass in `ui/`
- [x] 3.3 Run the app and check all three tabs at phone, laptop and wide widths
