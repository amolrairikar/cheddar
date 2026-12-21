## 1. Date and matching logic (pure)

- [x] 1.1 Add `api/recurrence.py` with `occurrences(rule, anchor, first_member_date, month)` for presets, custom intervals (days/weeks/months/years), `nth_weekday` (1-4 and -1), month-end clamping, backward extension over history, and the `on_date`/`after_count` ends; verify unit tests cover every "Expected dates" scenario
- [x] 1.2 Add the membership predicate (merchant ignoring case, direction from `transaction_type` or amount sign, optional exact absolute amount) and the best-rule tie-break (amount rule first, then lowest holder id); verify unit tests cover the "Recurring transaction membership" matching scenarios including iCloud+ vs AppleCare
- [x] 1.3 Add the status function (3-day grace, window -3/+14 days, nearest-unclaimed, dates settled in order) taking the current date; verify unit tests cover every "Occurrence status" scenario

## 2. Persistence

- [x] 2.1 Add the `transaction_recurrence` table (enum `CHECK`s, optional `amount`, `anchor_date`, merchant and direction snapshot, `ON DELETE CASCADE`) and `transaction_recurrence_members` table (single membership per transaction, `excluded` flag, cascades) to `api/db.py`; verify a database created before this change opens, gains the new tables, and leaves transactions unchanged
- [x] 2.2 Add db functions to set (replace), clear and read a rule, with `anchor_date`, merchant and direction snapshotted from the holder; verify tests for replace-leaves-one-rule, persistence across reopen, soft delete/restore keeping the rule, and anchor and criteria unchanged after later edits to the holder
- [x] 2.3 Add `relink` (all transactions against one rule, or a given set of transactions) implementing the deterministic membership rule, honoring `excluded`, always keeping the holder a member, and idempotent; verify db tests for history backfill, amount-specific vs amount-free rules, specific rule wins, edit makes match/stops matching, unlink stays unlinked, clearing removes membership and unlinks

## 3. Keep membership current on every write path

- [x] 3.1 Call `relink` from set/replace/clear of a rule and verify membership and the all-or-nothing behavior when the change fails part way
- [x] 3.2 Call `relink` for the affected transaction from `save_transaction` (email ingest), `create_transaction`, `restore_transactions` and `split_transaction`; verify tests that a matching new, restored or split-produced transaction becomes a member and a non-matching one does not
- [x] 3.3 Call `relink` from `update_transaction` only when `merchant`, `amount` or `transaction_type` changed; verify tests for joining and leaving, and that notes-only edits do nothing
- [x] 3.4 Add an unlink db function (non-holder members only) that records the exclusion; verify tests that unlinking the holder or a non-member is rejected and that the exclusion survives reopen, restore and later matching changes

## 4. Transaction API

- [x] 4.1 Add the rule models to `api/schemas.py` (preset forbids `interval`/`nth_weekday`; custom requires exactly one; range checks including positive `amount`; `extra="forbid"` so `anchor_date` is rejected) and read models with `anchor_date`; verify schema tests for every "Recurrence rule" scenario
- [x] 4.2 Add `recurrence` and `recurring_transaction_id` to `TransactionItem` and `_select_transactions` (join membership; `recurrence` only on holders); verify existing list, create and split tests still pass plus new tests for both fields
- [x] 4.3 Accept `recurrence` (rule or `null`) and `recurring_transaction_id: null` in `TransactionUpdate`/`update_transaction`, with 422 for invalid rules, a non-null `recurring_transaction_id`, unlinking the holder or a non-member, and 404 for unknown/deleted transactions; verify API tests for every "Recurrence on transaction items" scenario

## 5. Recurring endpoint

- [x] 5.1 Add `db.list_recurring(conn, month, today)` that loads active holders and their active members and returns occurrences with status, `posted_date`, `matched_transaction_id`, `matched_amount` and the summary; verify db tests including history in past months, a late post landing in the next month, and two Apple rules with different amounts
- [x] 5.2 Add `api/routers/recurring.py` with `GET /recurring?month=YYYY-MM` (422 for missing/malformed month, 500 on database errors, `today` from the UTC clock) and register it in `api/main.py`; verify API tests with a pinned date reproducing the mockup (on time, late-with-match, late-no-match, pending within grace, future pending), deleted holders excluded and restored, past and future months, and the empty case
- [x] 5.3 Add log lines matching the other routers (info on success, warning on rejected input); verify via the existing logging test pattern

## 6. Wrap-up

- [x] 6.1 Run the full API test suite plus the repo's lint and type checks (pre-commit config) and verify everything passes
- [x] 6.2 Update the API section of `README.md` or `docs/` if it documents the endpoints, and verify the new endpoints, fields and membership behavior are described
