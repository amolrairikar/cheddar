## Context

Transactions live in SQLite (`api/db.py`) and are edited through `PATCH /transactions/{id}`, where an omitted field is left alone and `null` clears it. Routers are thin: they call `db` functions and map errors to HTTP codes. Transactions enter through four paths that all need to keep recurring membership current: email ingest (`save_transaction`), manual create, edit (`update_transaction`), and split/restore. See proposal.md for motivation and the UI mockup for the behavior the data must support.

Parsed transactions often have no `transaction_type`; direction there is the sign of the amount. There is no authentication and no clock abstraction.

## Goals / Non-Goals

**Goals:**
- Let one marked transaction define a recurring transaction (merchant + direction, optionally an exact amount) and have all matching history and future transactions belong to it automatically.
- Expose membership on every transaction so a list can show a repeat icon, and let a user undo one mistaken match.
- Compute a month's expected occurrences and statuses on the server so the UI only renders.
- Keep date logic pure and unit-testable; upgrade existing databases in place.

**Non-Goals:**
- Auto-creating future transactions or reminders.
- Amount tolerance or ranges; the optional amount is exact.
- Manually linking an arbitrary transaction to a recurring transaction (only unlinking is supported), or per-occurrence skip/move.
- Any UI. A follow-up change covers it.

## Decisions

**1. A rule is attached to the transaction that was marked (the holder); membership is stored separately.**
`transaction_recurrence` (one row per holder, `ON DELETE CASCADE`) stores the schedule, end, optional `amount`, `anchor_date`, and a snapshot of the holder's `merchant` and `direction` at set time. `transaction_recurrence_members(transaction_id, recurrence_id, excluded)`, keyed on both ids, stores memberships, and `excluded = 1` rows record unlinks; a partial unique index on `transaction_id WHERE excluded = 0` keeps a transaction to one membership, while an unlink from one rule does not stop it joining another. Snapshotting merchant/direction makes the matching criteria stable if the holder is edited later. *Alternative:* a `recurring_series` entity with its own id. Rejected as more machinery; the holder's id is a sufficient, UI-friendly identifier.

**2. Membership is stored, not derived on read.**
The list needs `recurring_transaction_id` on every row, an unlink must stick, and the calendar needs the member set. Stored rows serve all three with a simple join. *Alternative:* derive membership from the rules each time. Simpler consistency, but every list call evaluates every rule per row and a per-transaction unlink has nowhere to live.

**3. One function decides membership; every write path calls it.**
`relink(conn, transaction_ids=None, rule_id=None)` recomputes membership for the given transactions, or for all transactions against one rule, using the deterministic rule: a transaction's best matching, non-excluded rule is the one with an `amount` before one without, then the lowest holder id. It is called from set/replace/clear rule (all transactions for that rule, plus any transaction a changed rule may free or claim), `save_transaction`, `create_transaction`, `update_transaction` (only when merchant, amount or transaction_type changed), `restore_transactions`, and `split_transaction`. All run inside the caller's database transaction. Cost is O(rules) per touched transaction, and rules are few. A transaction's membership is shown only while its holder is active, so a soft-deleted holder's members stop showing as recurring until it is restored (restoring re-evaluates everything). Because the outcome is a pure function of the data and the exclusions, repeated calls are idempotent. *Alternative:* SQL triggers. Rejected: the matching rule (case folding, direction fallback to amount sign) already lives in Python and triggers are hard to test and evolve.

**4. Matching criteria.**
Merchant: equal ignoring case (via the existing `casefold` function) on the effective merchant. Direction: `transaction_type` if set, else the sign of the effective amount. Amount, when the rule has one: `abs(Decimal(amount))` equality; when absent, any amount. The holder is always a member of its own rule even after later edits, so the rule never loses its own anchor. Matching is across all accounts.

**5. Rule set through `PATCH /transactions/{id}`; unlink through the same PATCH.**
`recurrence` (rule or `null`) and `recurring_transaction_id: null` fit the existing "omitted = unchanged, null = clear" convention and the edit panel's autosave. The pydantic model for the rule uses a discriminated shape (preset forbids `interval`/`nth_weekday`; custom requires exactly one) with `extra="forbid"`, which also rejects `anchor_date`. `recurring_transaction_id` accepts only `null`. *Alternative:* `PUT/DELETE /transactions/{id}/recurrence` plus an unlink route. Cleaner REST, but more calls and error surfaces for the UI.

**6. Anchor date fixed when set; schedule extends backward over history.**
`anchor_date` is the holder's date at set time and is the phase of the schedule. Expected dates are generated in both directions from the anchor (or by weekday for `nth_weekday`) and clipped to start at the first scheduled date on or after `min(anchor_date, earliest member date - 3 days)`. This is what lets the calendar show past months for history without inventing dates before the first real transaction. Editing the holder's date later does not move the schedule; re-saving the rule re-anchors it.

**7. Date logic lives in a pure module, `api/recurrence.py`.**
`occurrences(rule, anchor, first_member_date, month)` returns expected dates using only `datetime`/`calendar` (no `python-dateutil`). Month-based rules clamp the day to the month's last day; `nth_weekday` uses -1 for last. `after_count` counts from the first date by walking forward, bounded by the 999 cap. The same module holds the matching predicate and status function so both are testable without a database.

**8. Occurrence status is computed on read from stored membership.**
`GET /recurring` loads active holders and their active members, then for each rule settles expected dates in order, each taking the nearest unclaimed member within [expected-3, expected+14] (earlier on a tie). Status uses a fixed `GRACE_DAYS = 3`, returned in the response. A member satisfying no expected date (an irregular extra) simply does not appear in the calendar. Nothing about status is persisted, so edits, deletes and unlinks show up immediately. *Alternative:* persist an occurrence table. Rejected as derived data that must be invalidated on every edit.

**9. Today comes from an injectable clock.**
The router passes `datetime.now(UTC).date()` into the db function as `today` through a small `_today()` function that tests replace to pin the mockup's fixed date. The `month` query parameter is limited to years 1900 to 2199 so every date calculation stays inside Python's date range.

**10. Query window.**
Members are read for the whole rule (history is bounded by the data), because `first date` and `after_count` depend on the earliest member. The occurrence's `transaction_type` is the holder's direction (its type, or the sign of its amount when it has none), so it is never null. Expected dates are generated only for the requested month plus what is needed to count from the first date.

## Risks / Trade-offs

- [A merchant that bills two different things without distinct amounts (e.g. variable amounts for two services) merges into one recurring transaction] → The optional exact `amount` separates fixed-price cases; unlink handles one-offs. Variable-amount disambiguation is out of scope.
- [A price change with an `amount` rule stops matching new bills] → The user re-sets the rule with the new amount, which re-links history (older amounts become unlinked from the new rule; the old-amount history is lost from this recurring transaction). Noted for the UI change to explain.
- [Auto-linking surprises users who have many same-merchant purchases (e.g. a coffee shop)] → The UI change should make marking a deliberate act and surface how many history transactions will link; unlink is available per transaction. Clearing a rule removes all links in one step.
- [Edit-time re-evaluation can unlink a transaction the user did not expect] → Only when its own merchant, amount or type changes; the holder never leaves its rule.
- [`after_count` ends shift when history is linked, since counting starts from the earliest member] → Documented in the spec; preferred over counting from the anchor, which would make history look like it falls outside the series.
- [Two rules matching one transaction] → Deterministic tie-break (amount rule wins, then lowest holder id).
- [Weekday numbering confusion between clients] → The API uses weekday names, not numbers.
- [Splitting a transaction] → The updated first part keeps its rule and re-evaluates its membership; new parts are evaluated like any new transaction.

## Migration Plan

`CREATE TABLE IF NOT EXISTS` for `transaction_recurrence` and `transaction_recurrence_members` runs in `connect()`, so existing databases gain the tables when next opened and no transaction rows change. No rules exist yet, so no backfill. Rollback is dropping the two tables; older code ignores them.
