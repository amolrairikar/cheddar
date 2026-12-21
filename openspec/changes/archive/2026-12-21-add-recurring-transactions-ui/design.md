## Context

The UI is React 19 + Tailwind + shadcn components, with hash routing in `ui/src/lib/route.ts`, per-page components, plain `fetch` helpers in `ui/src/lib/*` against `VITE_API_URL`, and the detail panel in `TransactionPanel.tsx` (controls save on use through a patch callback owned by `TransactionsPage`). Tests are Vitest unit and component projects plus Playwright e2e against the real API seeded by `ui/e2e/seed.py`.

This change depends on `add-recurring-transactions-api` (the `recurrence` and `recurring_transaction_id` item fields, `PATCH` fields, and `GET /recurring`). The visual design is the approved mockup, which already uses the app's tokens. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- Match the mockup using existing tokens and components.
- Keep the panel's save-on-use behavior and error handling for the new controls.
- Make status readable without color, and everything keyboard reachable.

**Non-Goals:**
- Any backend logic; the UI shows what the API returns and does not decide membership or status.
- Manually linking a transaction to a recurring transaction, or skipping or moving an occurrence.
- Reminders or notifications for late occurrences.
- A separate series detail page; "Edit recurrence" reuses the transaction panel.

## Decisions

**1. A small data module, `lib/recurring.ts`, owns types, fetching and display helpers.**
It holds the `Recurrence`, `Occurrence` and summary types matching the API, `fetchRecurring(month)`, `ruleSummary(rule, anchor)` (the plain-language schedule text), `nextOccurrences(rule, anchor, count)` and the status helpers (badge text, late days). Like `positions.ts` and `categories.ts` it has no React, so it is unit-tested directly.

**2. The schedule preview is computed in the UI, mirroring the API's date rules.**
The panel shows the summary and next three dates as the user changes controls, before or without a round trip, and `PATCH` returns only the rule. The preview reimplements the small set of date rules in `lib/recurrence` and is covered by tests that use the same example dates as the API specs (month-end clamping, every 3 weeks, 4th Thursday, last Friday, end on date and after count). *Alternative:* a preview endpoint on the API. Cleaner single source of truth, but another endpoint and a request per keystroke; the rules are small and the test vectors guard against drift.

**3. Controls save on use through the existing patch path.**
The Recurring section calls the same patch callback as the other panel fields with `recurrence` (rule or `null`) or `recurring_transaction_id: null`. Numeric and date inputs keep a local draft and commit on blur or Enter like Merchant and Amount, with the same error display. Switching the section on sends the default rule at once, so the stored state and the section always agree. A failed patch reverts the control, as other fields do.

**4. The past-transactions list is built from the transactions list, not a new endpoint.**
It fetches transactions with the existing `merchant` filter and then keeps those whose merchant equals this one ignoring case and that have the same direction (using the same direction helper as the table). Labels come from stored state: `recurring_transaction_id` equal to this transaction's id is "Recurring"; an exact amount that differs is "Different amount"; a match that has a rule but no link is "Unlinked". The first 12 are shown, newest first, with a count of the rest. After any patch the list is reloaded so counts reflect the server's linking. *Alternative:* an API field listing members. Avoided to keep the backend change small.

**5. Recurring is a first-class route.**
`Route` gains `'recurring'`, and `parseRoute` splits the hash at `?` so `#transactions?open=<id>` still selects the Transactions page. `TransactionsPage` reads `open` once on load and opens that transaction (finding it by id in the list, fetching it if it is not on the loaded page). The Recurring page's "View transaction" and "Edit recurrence" use these links, so no shared state or router is needed.

**6. The Recurring page keeps its own month and selection state.**
`RecurringPage` owns the month (as `YYYY-MM`), view, selected occurrence key and the fetch state. A month is fetched when it changes, requests are cancelled when a newer one starts, and the last good month stays visible with an error and Retry if a later request fails. The calendar and list are separate presentational components over the same occurrences; chips and rows are real `<button>`s. Calendar cells use CSS grid with a fixed minimum width and a horizontally scrolling wrapper on narrow screens.

**7. Status colors are tokens, with icons and text carrying the meaning.**
On time, late and pending get background, foreground and border tokens in `index.css` next to `gain` and `loss`, verified against 4.5:1 text contrast. Icons come from `lucide-react` (check, triangle alert, clock). Pending also uses a dashed outline so the three differ by shape and lightness, not hue alone.

**8. "Today" comes from the API response.**
The page highlights the day equal to `today` from `GET /recurring`, which keeps the highlight and statuses consistent and lets e2e tests pin the date through the API's clock.

**9. The empty state needs to know whether any recurring transaction exists.**
When the current month has no occurrences, the page decides between "empty state" and "empty month" from the API's data: it treats the page as empty only if the month returns nothing and the transactions list has no item with a `recurrence`. This costs a single `GET /transactions` and is done only in the empty case.

## Risks / Trade-offs

- [Preview logic drifts from the backend's date rules] → Shared example vectors in tests; the saved rule and the Recurring page are authoritative and the panel summary is labelled as a preview of the schedule.
- [Turning Recurring off silently unlinks many transactions] → The section shows how many past transactions it marks, and a toast on turning off says how many were unlinked. Add a confirmation later if this proves surprising.
- [Auto-linking surprises users with a common merchant such as a coffee shop] → The past-transactions list is visible before and after turning it on, with per-row Unlink and a one-click way back by turning the switch off.
- [A price change under an exact amount leaves old bills as "Different amount"] → Documented in the section copy; the user changes the amount or switches to Any amount.
- [The past-transactions list only sees what the transactions list endpoint returns for the merchant] → It uses the same filter the table uses; the API has no pagination limit on that endpoint today.
- [Calendar accessibility] → Chips are buttons with full names; tests run the existing axe e2e accessibility check on the new page.
