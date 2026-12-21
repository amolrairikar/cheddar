## 1. Data and routing

- [x] 1.1 Add `recurrence` and `recurring_transaction_id` to the `Transaction` type and `recurrence` / `recurring_transaction_id: null` to `TransactionPatch` in `ui/src/lib/transactions.ts`; verify type-check and existing tests still pass
- [x] 1.2 Add `ui/src/lib/recurring.ts` with the API types, `fetchRecurring(month)`, `ruleSummary`, `nextOccurrences`, and status helpers (badge text, days late, signed amount); verify unit tests cover the summary wording for every preset and custom form, the date examples used by the API specs (month-end, every 3 weeks, 4th Thursday, last Friday, end on date, after N), and the status badge text scenarios
- [x] 1.3 Add `'recurring'` to `Route` and make `parseRoute` split the hash at `?`; verify `route.test.ts` covers `#recurring`, `#transactions?open=12`, unknown hashes, and that `#nowhere` still falls back to Investments
- [x] 1.4 Add the Recurring entry (repeat icon) after Investments in `AppSidebar.tsx` and the page in `App.tsx`; verify the entry is a link to `#recurring` marked `aria-current` when shown (component test)

## 2. Styling tokens

- [x] 2.1 Add on-time, late and pending color tokens to `ui/src/index.css` and verify each text/background pair meets 4.5:1 contrast with a unit test or documented check

## 3. Detail panel Recurring section

- [x] 3.1 Build `RecurrenceSection` (switch, preset buttons with `aria-pressed`, custom builder, Ends, Any/Exact amount, summary and next occurrences) in or beside `TransactionPanel.tsx`, saving through the existing patch callback with draft-and-commit inputs; verify component tests for turn on, turn off, preset, custom every N, custom 4th Thursday, invalid N, end on date, end after N, exact amount and any amount
- [x] 3.2 Add the past-transactions list (merchant filter fetch, equal-merchant and direction filter, labels, 12-row limit with a count of more, heading text) and Unlink buttons; verify component tests for each label, the heading wording, the "N more" line, and unlink updating the row and the count
- [x] 3.3 Add the linked-member variant (info text, Unlink, "View recurring transaction" link, no switch); verify a component test and that it shows the switch again after unlinking
- [x] 3.4 Show a toast when turning Recurring off saying how many transactions were unlinked; verify a component test

## 4. Transactions table indicator and deep links

- [x] 4.1 Show the repeat icon (accessible name "Recurring transaction") next to the merchant for rows with a `recurring_transaction_id`, alongside the split icon; verify `TransactionsTable.test.tsx` cases for icon present, absent, and both icons
- [x] 4.2 Open the transaction in the `open=<id>` query in `TransactionsPage` (fetching it if it is not on the loaded page) and do nothing for an unknown id; verify component or e2e tests for both

## 5. Recurring page

- [x] 5.1 Build `RecurringPage` with month state, fetch and cancel, Calendar/List buttons, Previous/Next/Today, loading placeholders, error with Retry, and the empty state; verify component tests with a mocked fetch for each state, month navigation and selection retention
- [x] 5.2 Build the summary cards and the calendar grid (Sunday start, dimmed neighbouring days, today highlight, chips with icon, name and selected state, horizontal scroll on narrow); verify component tests for chip placement, several chips on a day, chip accessible name and selection
- [x] 5.3 Build the list view and the occurrence detail card (schedule in words, signed amount, status badge wording, Expected/Posted/Account, "View transaction" and "Edit recurrence" links, no card when nothing is selected); verify component tests for matched on time, posted late, nothing found, upcoming, and the links' hrefs

## 6. End to end and wrap-up

- [x] 6.1 Extend `ui/e2e` seed data and mocks (and page objects) to cover recurring transactions, with the API's date pinned, and add Playwright specs: mark a transaction recurring and see the icon on history rows, change to an exact amount, unlink one row, switch off, and the Recurring page's month navigation, list view, detail card and empty state; verify `npm run e2e` passes
- [x] 6.2 Add the Recurring page to the accessibility e2e spec; verify there are no axe violations in calendar, list and empty states
- [x] 6.3 Run `npm run lint`, `npm run build` and `npm test` in `ui/`, and check the page in a browser against the mockup (calendar, list, panel section); verify all pass and note any deviations
