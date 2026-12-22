## 1. Persistence

- [x] 1.1 Add the `rules` and `transaction_rule_effects` tables to `SCHEMA` and the `pinned_fields` column to the transactions definition and column list in `api/db.py`, with the in-place upgrade that adds the column and seeds pins once from existing values; verify new tests in `tests/db` upgrade an old database without changing data, seed `category`, `merchant`, `tags` and `reviewed` pins, do not reseed on reopen, and reopen cleanly
- [x] 1.2 Make `update_transaction` pin the fields a client changes (not unchanged values, not `amount` or `transaction_date`) and clear their rule effects, behind a `pin` flag that the engine and a rule's split turn off; verify tests for pinned, unchanged, amount-only and engine writes
- [x] 1.3 Make `update_category` and `delete_category` update the stored rule JSON in the same step (rename follows; delete drops the action, nulls split parts and disables a rule left without actions); verify the persistence scenarios in tests

## 2. Engine

- [x] 2.1 Add `api/rules.py` with the rule and subject data classes, `matches` (all five condition forms, original values, case-insensitive merchant and account, absolute amount, direction of original amount) and `plan` (first rule wins per field, tags accumulate, disabled rules ignored, pinned fields skipped); verify a new `tests/rules` unit file for every operator, ordering, conflicts and tags
- [x] 2.2 Add `split_amounts` (Decimal cents, remainder part, last part absorbs rounding without a remainder, negative part skips) and verify tests for `-200.00` 70/30, `-100.01` 50/remainder and a negative remainder
- [x] 2.3 Add `db.apply_rules(conn, transaction_ids=None)` that loads rules, transactions, tags, pins and effects, reverts in memory, applies the plan, writes only differences and effects, skips deleted and split-group (raw column) transactions, and returns `changed` and `skipped`; verify `tests/db/test_rules_db.py` covers revert-then-recompute, repeatability, rule no longer matching, deleted skipped and stable `reviewed_at`
- [x] 2.4 Apply split rules in `apply_rules` through the existing split row creation with pinning off: parts keep merchant, date, direction and account, each part takes its category, effects are written, later rules are skipped, edited, reviewed and already-split transactions are skipped; verify tests for split once, rounding, edited skipped, a rule-set review not blocking, and the group surviving rule deletion

## 3. Hooks

- [x] 3.1 Call `apply_rules` from `save_transaction` (only for an inserted row), `create_transaction` and `restore_transactions`; verify tests that a new, a hand-created and a restored transaction are ruled, that a duplicate email is not changed, and that `POST /refresh` applies rules and, when applying fails, saves nothing and moves no email (extend `tests/api/test_main.py`)

## 4. Rules API

- [x] 4.1 Add rule schemas to `api/schemas.py` (conditions and actions as discriminated unions with all validation in the spec, rule item with `matched_count`, request and result models) and extend `TransactionItem` with `pinned_fields` and `applied_rules`; verify schema tests for each invalid case in the spec
- [x] 4.2 Add db functions for list, create (position, `from_transaction_id` unpinning), update, delete (`keep_changes` pins the values and drops effects), reorder and the preview connection logic; verify `tests/db/test_rules_db.py` covers position shifting, gap closing, keep-changes pinning and unpinning from a source transaction
- [x] 4.3 Fill `pinned_fields` and `applied_rules` in `_select_transactions` with batched queries; verify list, update, create, split and restore items show them in tests
- [x] 4.4 Add `api/routers/rules.py` with `GET /rules`, `POST /rules`, `PATCH /rules/{id}`, `DELETE /rules/{id}`, `PUT /rules/order`, `POST /rules/preview` and `POST /rules/run`, with 404, 422 and 500 handling and logging, register it in `api/main.py` before the id routes; verify `tests/api/test_rules_api.py` covers every scenario in the rules-api spec, including availability during a refresh and a database failure

## 5. Checks

- [x] 5.1 Search `README.md` and `docs/` for endpoint or schema documentation and update it if any exists; verify by grep and note the result
- [x] 5.2 Run `pytest`, the repository linters and type checks (see `.pre-commit-config.yaml`), and `openspec validate rules-engine-api`; verify all pass

## 6. Rules overwrite hand edits

- [x] 6.1 In `plan` and `apply_rules`, stop skipping pinned fields: a rule sets every field it applies to, removes that field from `pinned_fields` and writes its effect, and the revert step no longer excludes pins; verify updated tests in `tests/rules` and `tests/db/test_rules_db.py` for a manual category overwritten, an untouched pinned field kept, a later hand edit lasting until the next run, tags kept when a rule adds tags, and repeatability
- [x] 6.2 Let split rules split hand-edited transactions (still skipping reviewed and already-split ones), and change `skipped` in results and `skipped_pinned` in previews to `skipped`, counting only transactions a split rule left unsplit; verify tests for a split of an edited transaction, a reviewed one skipped, and the counts in create, update and preview responses
- [x] 6.3 Make `delete_rule(keep_changes)` keep the values and mark them as the user's own without protecting them; verify the delete tests, then run `pytest`, the linters, `ty` and `openspec validate rules-engine-api`; verify all pass

## 7. Remove from_transaction_id
- [x] 7.1 Remove `from_transaction_id` from the create and preview requests (`schemas.py`, the router, `create_rule`, `preview_rule`) and delete `_release_pins`; verify updated schema, db and API tests (the field is now rejected as unknown, a matching rule still takes over an edited transaction), then run `pytest`, the linters, `ty` and `openspec validate rules-engine-api`; verify all pass

## 8. Preview detail

- [x] 8.1 Record skipped transaction ids in `ApplyResult`; in `preview_rule` snapshot before and diff after, add `unchanged`, and return the ordered sample with `outcome` and `changes` (schemas, router); verify tests in `test_rules_db.py`, `test_rules_api.py` and `test_rules_schemas.py` for counts summing to `matched`, per-field before/after, tags, split, skipped, unchanged, sample order, `rule_id` edits and nothing stored, then run `pytest`, the linters, `ty` and `openspec validate rules-engine-api`; verify all pass
