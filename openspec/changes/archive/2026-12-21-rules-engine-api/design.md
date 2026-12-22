## Context

See proposal.md for motivation and specs/ for the requirements. Transactions live in one SQLite table in `api/db.py`. Parsed emails store `original_*` values and edits are overrides beside them (`merchant`, `amount`, `transaction_date`, `category`, `transaction_type`, `notes`, `reviewed_at`; tags in `transaction_tags`). `PATCH /transactions/{id}` goes through `db.update_transaction`; `save_transaction` (email ingest, called from `main._persist` inside one `with conn:`), `create_transaction` and `restore_transactions` already end by calling `_relink` for recurring membership, which is the model to follow for a derived, recomputed layer. `api/recurrence.py` is a pure module with no database access. Every write endpoint opens its own connection and commits through `with closing(...) as conn, conn:`.

## Goals / Non-Goals

**Goals:**
- One deterministic function from (rules, original values, the user's hand-set values) to the rule-owned state of a transaction, so edit, reorder and delete are all "recompute".
- The same code path for the real application and for the dry-run preview.

**Non-Goals:**
- Any UI (separate changes).
- Un-splitting, protecting hand edits from rules (rules always win), matching on edited values, OR conditions, regular expressions, rules over amount or date as actions.

## Decisions

**Pure engine in `api/rules.py`, DB glue in `db.apply_rules`.** The module holds the data classes, `matches(rule, subject)`, `plan(rules, subject, pinned)` (the first-wins-per-field resolution, tag accumulation and the split decision) and `split_amounts(amount, parts)` (Decimal, cents, remainder). It is unit-testable like `recurrence.py`. `apply_rules(conn, transaction_ids=None)` loads rules, transactions, tags, pins and effects in a few queries, computes the desired state in Python, and writes only the differences. At personal-finance scale (thousands of rows) one in-memory pass is simpler and faster than per-row SQL; a full backfill is one pass.

**Recompute, don't patch.** For each eligible transaction the baseline is "the row with rule effects reverted in memory"; the plan is applied on top; the difference from what is stored is written. Reverting means: a rule-set merchant, category, type or notes goes back to none, `reviewed` to needing review, rule-added tags are removed. Because only differences are written, re-running is a no-op and `reviewed_at` keeps its timestamp. `changed` is the number of rows with a difference (plus rows a split created). Alternative considered: apply rules only to the new rule on create. Rejected because edit, disable, reorder and delete would need bespoke inverse logic and could disagree with a full run.

**Pins are a record, not a protection; effects are a table.** Rules overwrite hand edits, so `pinned_fields` guards nothing. It records which fields the user set by hand and no rule has set since, which the "Create rule" card reads. When the engine writes a field it removes that field from the pins and writes the effect. `transactions.pinned_fields` is a comma-separated text column (six possible values, never queried by value). `transaction_rule_effects(transaction_id, field, detail, rule_id)` has primary key `(transaction_id, field, detail)`; `detail` is the tag for `tags` rows and empty otherwise, except that a `transaction_type` row keeps the type the transaction had before the rule set it, because a hand-made transaction starts with one and reverting must not lose it; both foreign keys cascade, so deleting a rule or a transaction cleans up. A `split` effect is written for every part of a rule's split, so `applied_rules` can show it. Alternative: store provenance as JSON on the transaction. Rejected because the rule-delete cleanup and the "what did rule X do" queries are simple with a table.

**Seed pins when the column is added.** An existing database has user edits that were never recorded as pins; seeding records them so the card works for old transactions too. `_upgrade` runs the seeding once, in the same step that adds the column, using "a value is present" as the signal (parsed emails never have a category, type, notes, tags, review or merchant override, so any value is the user's). The seeded pins protect nothing: the first backfill overwrites any of them that a rule sets.

**Marking lives in the client edit path only.** `update_transaction` gains a `pin` flag, true for `PATCH` and a user's split, false for the engine's own writes and for a rule's split. A change to a field's current value is not a pin. Writing `reviewed` by hand pins even when reverting, because it is the user's choice. `create_transaction` pins the category, notes and tags the user entered, but not the type.

**Matching uses original values.** Subjects are built from `original_merchant`, `original_account_name` and `original_amount` (type from its sign). This keeps one rule's output from changing another's input and makes the result independent of evaluation history. Alternative: match on effective values, which makes order dramatically more subtle (a rename could newly match a later rule) and non-repeatable once pins exist.

**Split rules use the existing split machinery.** `split_transaction`'s row creation is reused with a flag that skips pinning. Parts take the parent's current merchant, date, direction and account, the rule's percents, and category. Eligibility is checked after the in-memory revert and before applying the plan, using only the user's own state: not already in a split group (the raw column, not the displayed one, so a split the user undid by deleting the parts is not re-split by a rule), and not reviewed. Hand-edited fields do not block a split. A reviewed state that an earlier rule set does not block a later split rule. After a successful split the rest of the plan for that transaction is discarded and its effects are `split`; the parts are skipped on later runs because they carry the group. Alternative: split as a field action alongside others. Rejected because combining part-level categories with parent-level actions has no sensible meaning.

**Triggers.** Rule writes, `POST /rules/run`, `save_transaction` (after the insert, only when a row was inserted), `create_transaction` and `restore_transactions` each call `apply_rules` with the ids concerned (all, for rule changes) inside the caller's transaction, so a failure rolls everything back, including a refresh, which then moves no email. Per-transaction applies reload the (small) rule list; a refresh that saves many emails does one extra rule query per transaction.

**Preview is the real code run and rolled back.** `POST /rules/preview` opens its own connection, writes the draft rule (or replaces `rule_id`) and its backfill exactly like a create or edit, reads the counts and sample, and rolls back without committing. `skipped` counts the matching transactions a split rule left unsplit, computed from the pre-apply state. Alternative: a parallel read-only matching path. Rejected because it would drift from the real behaviour.

**Positions are 1..N integers rewritten in code.** No unique index, since shifting rows would transiently collide. Create at `position` shifts later rules down; delete closes the gap; `PUT /rules/order` rewrites positions from the list and must match the existing id set exactly.

**Rules store their JSON canonically.** `conditions` and `actions` are validated by Pydantic (discriminated unions in `schemas.py`) and stored as JSON text with the category spelled as the category list spells it. Category rename and delete update the stored JSON in the same step as the category change (`update_category`, `delete_category`), so rules never name a category that does not exist.

**Routes.** `api/routers/rules.py` follows `categories.py`: own connection per request, `closing(...)` plus the transaction context, `sqlite3.Error` and `OSError` to 500, and `logger` calls. `/rules/order` and `/rules/preview` and `/rules/run` are registered before `/rules/{id}`. `TransactionItem` gains `pinned_fields` and `applied_rules`, filled in `_select_transactions` with two batched queries.

## Risks / Trade-offs

- [A full backfill rewrites many rows in one request] → one in-memory pass and diff-only writes; fine at this scale, and `POST /rules` returns counts so the UI can report them. Revisit if a database reaches tens of thousands of transactions.
- [A new or reordered rule can silently overwrite many hand edits] → deliberate (rules win); the preview's counts and samples show the effect before saving, and deleting the rule restores the values it overwrote only to what they were before the rule, since the earlier hand value is not kept.
- [Hand-editing tags pins all tags; a rule that adds a tag unpins them] → the tags already there are kept and the rule's tags are added.
- [Deleting a split rule or a split part leaves the effect rows gone while the rows stay split] → intentional: splits are never undone automatically; the group column alone keeps them out of the engine.
- [Rule-created reviews and `reviewed_at`] → only written on a state change, so timestamps are stable.
- [Preview on a large database does a full apply] → it is read-then-rollback on a single connection; acceptable for the same scale reasons.

## Migration Plan

Opening an existing database adds `rules`, `transaction_rule_effects` and `transactions.pinned_fields`, and records the user's existing values once, all inside the existing `_upgrade` path, so it is repeatable and needs no manual step. Rollback of the code leaves the extra column and tables, which older code ignores. No data is removed.

## Preview detail

`preview_rule` snapshots merchant, category, type, notes, reviewed state and tags of active, unsplit transactions before saving the draft, then diffs the matching ones after applying, all inside the rolled-back transaction. `ApplyResult` also records which transaction ids a split rule skipped, so each match is classed `changes`, `unchanged` or `skipped` (`unchanged = matched - would_change - skipped`). Split rows report one `split` change with the part count. The sample is up to 5 rows ordered changes, unchanged, skipped, newest first. For an edit (`rule_id`) the diff is against the state with the stored rule applied, i.e. what the edit changes. Rejected: returning per-transaction diffs from `apply_rules` itself, to keep the write path untouched.
