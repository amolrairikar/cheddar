## Why

Users want to mark a transaction as recurring (rent, subscriptions, paychecks) and see on a calendar whether each occurrence arrived on time, late, or is still pending. Marking one transaction should also mark every matching transaction, past and future, as part of that recurring series, so the transaction list and the calendar tell the same story. The UI mockup for this needs data the API cannot yet provide: a recurrence rule, the set of transactions that belong to it, and a status for each expected date. This change builds that backend so the UI change can follow.

## What Changes

- A transaction can be marked **recurring** by giving it a recurrence rule: a preset frequency (weekly, biweekly, monthly, quarterly, semiannual, yearly) or a custom one (every N days/weeks/months/years, or the Nth or last weekday of each month), plus an end condition (never, on a date, or after N occurrences).
- The rule defines **what counts as the same recurring transaction**: the same merchant and direction (income or expense), and optionally an exact **amount**. With an amount, two bills from one merchant (for example iCloud+ and AppleCare from Apple) are two separate recurring transactions. Without one (for example a utility bill that varies), the merchant alone decides.
- Marking a transaction recurring **links every matching existing transaction**, however old, to it. Matching transactions that arrive later (email refresh, manual add) or that start matching after an edit are **linked automatically**. A user can unlink an individual mistaken match, and it stays unlinked.
- Transaction items expose `recurrence` (on the transaction that holds the rule) and `recurring_transaction_id` (on every linked transaction, so the UI can show the repeat icon on each).
- `PATCH /transactions/{id}` accepts `recurrence` to set, replace or clear (`null`) the rule, and `recurring_transaction_id: null` to unlink a linked transaction.
- New `GET /recurring?month=YYYY-MM` endpoint returns every expected occurrence in that month, each with a status of `on_time`, `late` or `pending`, the linked transaction that satisfied it (if any), and month totals. History before the marked transaction is included, back to the earliest linked transaction. A fixed 3-day grace period applies.
- New SQLite tables for rules and links, created automatically on existing databases. No data is altered or removed.

## Capabilities

### New Capabilities
- `recurring-api`: recurrence rule model, which transactions belong to a recurring transaction and how they are linked and unlinked, expected-date generation, occurrence status, and the `GET /recurring` endpoint.

### Modified Capabilities
- `transaction-api`: transaction items expose `recurrence` and `recurring_transaction_id`; `PATCH /transactions/{id}` can set or clear the rule and unlink a transaction.
- `persistence`: storage of recurrence rules and links, including unlinked matches, and their behavior on soft deletion and restore.

## Impact

- `api/db.py` (new tables, rule and link maintenance called from create, ingest, edit, restore and split, month query), new `api/recurrence.py` (pure date and matching logic), `api/schemas.py`, `api/routers/transactions.py`, new `api/routers/recurring.py`, `api/main.py` (router registration).
- New and extended tests under `tests/api` and `tests/db`.
- No new dependencies. The UI is out of scope and covered by a separate follow-up change.
