## 1. Routing and shell

- [x] 1.1 Add `ui/src/lib/route.ts` (hash route parsing, a `useRoute` hook on `hashchange`, default to Investments) with unit tests for known, unknown and empty hashes; verify `npm test` passes
- [x] 1.2 Update `ui/src/App.tsx` to render the page for the route with a per-route content width, and `ui/src/components/AppSidebar.tsx` to take the current entry from the route and render `#investments` / `#transactions` links (Dashboard stays inert); verify in a browser that the entries switch pages, mark the current page, and work with back/forward and direct links

## 2. Shared components

- [x] 2.1 Add the shadcn components checkbox, select, popover, calendar, badge, tabs and textarea with the CLI (pinning `react-day-picker` to an exact version in `ui/package.json`); verify `npm run build` and `npm run lint` pass with them imported once
- [x] 2.2 Add a `useMediaQuery` hook in `ui/src/hooks/` and verify it with a unit test or a manual resize check that switches between two layouts

## 3. Data layer

- [x] 3.1 Add `ui/src/lib/transactions.ts` types and request helpers (`fetchTransactions`, `createTransaction`, `updateTransaction`, `deleteTransactions`, `restoreTransactions`, `fetchCategories`, `createCategory`) using `API_URL`; verify with Vitest tests that mock `fetch` and check URLs, methods, bodies, and that a non-OK response throws
- [x] 3.2 Add direction and amount helpers (`direction`, `magnitude`, `storedAmount`, money formatting with sign) and verify tests for negative, positive, type-overrides-sign and zero amounts
- [x] 3.3 Add `matchesSearch`, `filterTransactions` and `tabCounts` (counts ignore the tab) and verify tests for each searched field, multi-word search, each filter, Uncategorized, friendly-vs-original account names, and combined filters
- [x] 3.4 Add `sortTransactions`, `groupByDay` (nets in whole cents) and `paginate` (clamping, page-number windows with ellipses, range text) and verify tests including ties, empty lists and a vanished last page
- [x] 3.5 Add date helpers (`datePresets`, `defaultRange`, `inRange`, `rangeLabel`, `applyRangeClick`) and verify tests for each preset on a fixed date, a year boundary, reversed picks, All time and no off-by-one near midnight
- [x] 3.6 Add `inversePatch` (restores edited-versus-original merchant, amount and date as `null` or text) and `nextUnreviewedId`, and verify with tests

## 4. Page, toolbar and table

- [x] 4.1 Build `TransactionsPage` with load, skeleton, error with retry, and state for tab, search, filters, sort, paging and selection; verify in a browser against a seeded database that the table loads once and view changes make no new list request
- [x] 4.2 Build `TransactionsToolbar` with the full-width search, the date-range button and `DateRangePicker` (presets plus the calendar), category/account/tag/type selects, and removable chips with Clear all; verify each spec scenario by hand, including the default last-30-days range and chip labels
- [x] 4.3 Build `TransactionsTable` and `ReviewDot` (tabs with counts, day groups with nets, sortable headers, category pills with colors, tags, signed amounts, selection checkboxes, review states and the toggle) ; verify visually that needs-review and reviewed rows differ by shape, label and tint, and that the dot toggles without opening the panel
- [x] 4.4 Build `TransactionsPagination` (range text, previous/next, page numbers with ellipsis, rows per page 10/15/25/50) and the header select-all for the current page; verify by hand with more than seven pages, and that every view change returns to page 1
- [x] 4.5 Build `BulkBar` (mark reviewed, set category, add tag, delete, cancel) with concurrent requests and a success/failure summary; verify by hand, including a forced partial failure (stop the API mid-action)

## 5. Panel, add and undo

- [x] 5.1 Build `TransactionPanel` for editing (heading, merchant, amount, date, type, `CategoryPicker`, `TagEditor`, notes, Source with Restore original, review and delete buttons) with save-on-blur/Enter and inline errors, docked on wide screens and in the `Sheet` on narrow ones, returning focus to the row on close; verify each edit scenario by hand and that only changed fields are sent
- [x] 5.2 Implement "+ New" category (reuse an existing name ignoring case, otherwise create and assign, handle a 409) and verify that the new category appears in the panel, the filter, the bulk bar and the add form
- [x] 5.3 Implement add mode in the same panel (account field with existing and typed names, defaults, validation, signed amount, hidden-by-filters notice, Cancel and Escape discarding) and verify a created transaction in the API and in the table
- [x] 5.4 Implement undo notices for edits, reviews, bulk changes, deletes and adds using `inversePatch`, restore and delete requests; verify each undo by hand and that a failed save shows an error and leaves the row unchanged
- [x] 5.5 Implement close-panel-on-mark-reviewed and delete-closes-panel behavior; verify by hand

## 6. States and accessibility

- [x] 6.1 Implement the empty states ("Inbox zero", "No matching transactions" with clear filters) and verify both by hand
- [x] 6.2 Check accessibility: names on all controls, tab and row semantics (`aria-selected`, `aria-current`), keyboard operation of the dots, checkboxes, headers and pagination, focus return, and text contrast of the new colors; verify with a keyboard-only pass and note any contrast issue fixed

## 7. Verify

- [x] 7.1 Run `npm run lint`, `npm run build` and `npm test` in `ui/` and the Python tests, and verify all pass
- [x] 7.2 Run the stack with a copy of a real database and walk through every scenario in `specs/ui-transactions/spec.md`, plus the Investments page and the sidebar at wide and narrow widths; verify each passes or record what does not
- [x] 7.3 Run `openspec validate add-transactions-page --strict` and verify it passes
