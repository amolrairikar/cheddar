## Why

Every correction a user makes, such as renaming `STARBUCKS #4412` to `Starbucks` and filing it under Dining, has to be repeated on every other matching transaction and again on each new one that arrives by email. A rules engine lets one correction be codified once and applied to past and future transactions, in an order the user controls.

## What Changes

- Add stored **rules**: a name, a position in a run order, an enabled flag, conditions and actions.
  - Conditions (all must match): merchant contains or equals text; amount equals, is between, at least or at most a value; account is a value; type is Income or Expense. They match the transaction's **original** merchant, account, amount and direction, never its edited values.
  - Actions are either field actions (set category, rename merchant, add tags, set type, mark reviewed, set notes) or exactly one split into parts by percent, with at most one remainder part that absorbs rounding.
- Add a rules engine. Rules run top to bottom; each field is set by the first rule that sets it; rules **overwrite fields the user edited by hand**, so a hand edit lasts until the next rule run that sets that field; a matching split rule applies once, stops further rules for that transaction, and is never undone by editing or deleting the rule. Split rules skip transactions the user marked reviewed.
- Track what a rule set, so that re-running reverts and recomputes exactly: fields a rule changed are recorded per transaction and rule.
- Run the engine inside the caller's database transaction whenever rules change (create, edit, delete, reorder, enable or disable: a full backfill of past transactions), when an email transaction is saved, when a transaction is created by hand, and when one is restored.
- Add endpoints: `GET /rules`, `POST /rules`, `PATCH /rules/{id}`, `DELETE /rules/{id}`, `PUT /rules/order`, `POST /rules/preview` (a dry run that writes nothing) and `POST /rules/run`.
- Deleting a rule reverts what it changed, or with `keep_changes=true` keeps the values and marks them as the user's own.
- Transaction items gain `pinned_fields` (the fields edited by hand that no rule has set since; it protects nothing and lets the UI offer to make a rule from the edits) and `applied_rules` (which rules set which fields). Client edits through `PATCH /transactions/{id}` mark the fields they change.

No UI is part of this change. The Rules page and the "Create rule" card follow in `rules-settings-page` and `create-rule-from-edit`.

## Capabilities

### New Capabilities

- `rules-api`: rule model and validation, matching, ordering and conflict semantics, hand edits being overwritten, splits, when rules run, and the rules endpoints.

### Modified Capabilities

- `persistence`: new rules table, per-transaction pinned fields and rule effects, upgraded in place on existing databases (values already present are recorded as the user's own); rules follow category renames and deletions.
- `transaction-api`: client edits mark fields as set by hand; transaction items report `pinned_fields` and `applied_rules`.
- `refresh-api`: transactions saved by a refresh have the rules applied before the refresh finishes.

## Impact

- Code: `api/db.py` (schema, upgrade, `apply_rules`, hooks in `save_transaction`, `create_transaction`, `update_transaction`), new `api/rules.py` (pure matching and split math, like `api/recurrence.py`), new `api/routers/rules.py`, `api/main.py`, `api/schemas.py`; tests under `tests/db` and `tests/api`.
- Data: one new column on `transactions` and two new tables, added automatically to existing databases. Existing transactions start with no rule effects, and every value they already hold (edited merchant, category, type, notes, tags, reviewed) is recorded as the user's own. A backfill overwrites such a value when a rule sets that field.
- API: additive. Two new fields on transaction items. No new dependencies.
- Design mock: https://claude.ai/artifact/SbdSUbC8RCTwRhGnbWJEQb
