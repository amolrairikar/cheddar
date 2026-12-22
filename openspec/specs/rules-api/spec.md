# rules-api Specification

## Purpose
Lets a user codify the corrections they make to transactions as ordered rules that apply to every matching past transaction and to every future one, and manage those rules through an API.

## Requirements

### Requirement: Rule model
A rule SHALL have a `name`, an `enabled` flag, `conditions` and `actions`, and a position in the run order. A `name` SHALL be 1 to 100 characters after trimming. Positions SHALL be the whole numbers 1 to N, one per rule, with 1 running first. `conditions` SHALL be a list of 1 to 10 conditions that must all match:
- `{"field": "merchant", "operator": "contains" | "equals", "value": <non-blank text>}`;
- `{"field": "amount", "operator": "equals" | "at_least" | "at_most", "value": <decimal string, zero or more>}`;
- `{"field": "amount", "operator": "between", "min": <decimal>, "max": <decimal>}`, with `min` not above `max`;
- `{"field": "account", "operator": "is", "value": <non-blank text>}`;
- `{"field": "type", "operator": "is", "value": "Income" | "Expense"}`.

`actions` SHALL be an object with exactly one of two keys. `fields` SHALL be an object with at least one of `category` (the name of an existing category, stored with the category's own spelling), `merchant` (non-blank text), `tags` (a non-empty list of non-blank strings), `transaction_type` (`Income` or `Expense`), `reviewed` (`true`) and `notes` (non-blank text of at most 2000 characters). `split` SHALL be a list of 2 to 20 parts, each with a `percent` (a decimal above 0 and at most 100) and an optional `category` (an existing category or `null`); the last part MAY instead be `{"remainder": true, "category": ...}`, and no other part MAY be a remainder. Without a remainder part the percents SHALL add up to exactly 100; with one they SHALL add up to less than 100. Surrounding whitespace SHALL be removed from text values.

#### Scenario: Field rule accepted
- **WHEN** a client creates a rule with the condition `merchant contains "starbucks"` and the action `{"fields": {"category": "Dining", "tags": ["coffee"]}}`
- **THEN** the rule is stored and returned with those conditions and actions

#### Scenario: Split rule accepted
- **WHEN** a client creates a rule with the action `{"split": [{"percent": "70", "category": "Groceries"}, {"remainder": true, "category": "Shopping"}]}`
- **THEN** the rule is stored and returned as given

#### Scenario: Invalid rules rejected
- **WHEN** a rule has a blank name, no conditions, an unknown category, an empty `fields` object, both `fields` and `split`, percents that add up to 90 with no remainder part, or a remainder part that is not last
- **THEN** the system responds 422 and stores nothing

### Requirement: Matching uses original values
A rule SHALL match a transaction when every one of its conditions holds for the transaction's original values, never its edited ones. `merchant` SHALL compare against the original merchant ignoring case, `contains` meaning it includes the value and `equals` meaning it is the same text after trimming. `amount` SHALL compare the absolute value of the original amount. `account` SHALL compare the original account name ignoring case. `type` SHALL compare the direction of the original amount: `Expense` when it is negative and `Income` otherwise. Editing a transaction's merchant, amount, type or account name therefore SHALL NOT change which rules match it, and a rule's own changes SHALL NOT change what later rules match.

#### Scenario: Edited merchant does not change matching
- **WHEN** transaction `STARBUCKS #4412` was renamed to `Coffee` and a rule matches `merchant contains "starbucks"`
- **THEN** the rule still matches it

#### Scenario: Amount range
- **WHEN** a rule has `amount between 5 and 10` and a transaction's original amount is `-6.75`
- **THEN** the rule matches it

#### Scenario: Earlier rule does not affect later matching
- **WHEN** an earlier rule renames the merchant to `Starbucks` and a later rule matches `merchant contains "starbucks"` against original merchant `STARBUCKS #4412`
- **THEN** the later rule matches because of the original merchant, not the new name

#### Scenario: Type condition
- **WHEN** a rule has `type is Income` and a transaction's original amount is `3200.00`
- **THEN** the rule matches it

### Requirement: Rule order and conflicts
Enabled rules SHALL be considered from position 1 upwards. For a transaction, each field SHALL be set by the first matching rule whose actions set it; later matching rules SHALL still set the fields that earlier rules left alone. `tags` SHALL be added to the transaction's tags without removing any, from every matching rule. Disabled rules SHALL have no effect.

#### Scenario: First rule wins per field
- **WHEN** rule 1 sets category `Dining` and rule 2 sets category `Miscellaneous` and merchant `Starbucks`, and both match a transaction
- **THEN** its category is `Dining` and its merchant is `Starbucks`

#### Scenario: Reordering flips the winner
- **WHEN** rule 2 is moved above rule 1
- **THEN** the same transaction's category becomes `Miscellaneous`

#### Scenario: Tags accumulate
- **WHEN** two matching rules add the tags `coffee` and `work`
- **THEN** the transaction has both tags, plus any tags it already had

#### Scenario: Disabled rule ignored
- **WHEN** the only matching rule is disabled
- **THEN** the transaction is not changed by it

### Requirement: Rules overwrite hand edits
Rules SHALL set every field they apply to, including fields the user changed by hand through `PATCH /transactions/{id}`, whether a rule is created, edited, enabled, reordered, deleted or applied to a new transaction. A hand edit therefore lasts until the next time rules are applied to that transaction and a rule sets that field. Each transaction SHALL record which of `merchant`, `category`, `transaction_type`, `notes`, `tags` and `reviewed` the user has changed by hand and that no rule has set since (its pinned fields); the record protects nothing, and exists so that a client can offer to turn the edits into a rule. When a rule sets a field, that field SHALL stop being listed as pinned and SHALL count as set by the rule. Rules SHALL NOT pin anything. Changing `tags` by hand SHALL pin all of the transaction's tags, and a rule that adds tags SHALL then unpin them and keep the tags already there.

#### Scenario: Rule overwrites a manual category
- **WHEN** a user sets a transaction's category to `Groceries` and a rule that sets `Dining` is then created
- **THEN** its category is `Dining`, `category` is no longer pinned and the rule is listed in `applied_rules`

#### Scenario: Fields no rule sets stay
- **WHEN** a rule renames the merchant of a transaction whose category the user set to `Groceries`
- **THEN** the merchant is renamed and the category stays `Groceries`, still pinned

#### Scenario: A later edit lasts until the next run
- **WHEN** a rule has set `Dining`, the user changes the category to `Groceries`, and rules are later applied again
- **THEN** the category is `Groceries` after the edit and `Dining` again after the next run

### Requirement: Applying rules recomputes what rules set
The system SHALL record, per transaction and field, which rule set it. Applying rules to a transaction SHALL first revert every field a rule set earlier (a merchant to its original, a category, type or notes to none, reviewed to needing review, and the tags rules added removed) and then apply the matching rules in order, so the result depends only on the rules, their order, the original values and the values the user set by hand. Deleted transactions SHALL be skipped, as SHALL transactions that are part of a split (including those a rule split). Applying SHALL be repeatable: applying the same rules twice SHALL give the same result as applying them once.

#### Scenario: Edit reverts then recomputes
- **WHEN** a rule set category `Dining` and is edited to set `Streaming`
- **THEN** each affected transaction ends with `Streaming`, not both

#### Scenario: Rule no longer matches
- **WHEN** a rule's condition is edited so that a previously matched transaction no longer matches
- **THEN** the changes that rule made to it are reverted

#### Scenario: Repeatable
- **WHEN** the rules are applied twice with no change in between
- **THEN** the second application changes nothing

#### Scenario: Deleted transactions skipped
- **WHEN** a matching transaction is deleted and a rule is created
- **THEN** the deleted transaction is not changed

### Requirement: Split rules
A rule whose action is `split` SHALL, for each matching transaction that is not already part of a split and is not reviewed, split it by the percents of its parts of the transaction's current amount, using the same effect as `POST /transactions/{id}/split`. The first part SHALL update the existing transaction and every other part SHALL be a new transaction on the same account with the same merchant, date and type, needing review. Each part SHALL take the part's category. Amounts SHALL be rounded to cents, the remainder part SHALL take whatever is left so the parts add up exactly, and without a remainder part the last part SHALL absorb the rounding. If any part would be negative the transaction SHALL be skipped. A split rule that splits a transaction SHALL stop further rules from applying to it. A transaction the user marked reviewed SHALL be skipped by split rules, and processing SHALL continue with the later rules. Fields the user edited by hand SHALL NOT prevent a split. A transaction SHALL never be split by a rule more than once, and editing, disabling or deleting a split rule SHALL NOT merge or change transactions it already split.

#### Scenario: Split by percent
- **WHEN** a rule splits `COSTCO WHSE #118` 70% to Groceries and 30% to Shopping and a matching transaction has the amount `-200.00`
- **THEN** it becomes two transactions of `-140.00` Groceries and `-60.00` Shopping sharing a split group

#### Scenario: Rounding absorbed
- **WHEN** a transaction of `-100.01` is split 50% and a remainder part
- **THEN** the parts are `-50.01` and `-50.00` or `-50.00` and `-50.01` and add up to `-100.01`

#### Scenario: Split once
- **WHEN** the rules are applied again after a split
- **THEN** no further transactions are created

#### Scenario: Edited transaction is split
- **WHEN** a matching transaction has a manually set category
- **THEN** a split rule splits it and each part takes its own category

#### Scenario: Reviewed transaction skipped
- **WHEN** a matching transaction was marked reviewed by hand
- **THEN** a split rule leaves it unsplit

#### Scenario: Deleting the rule keeps the split
- **WHEN** a split rule is deleted
- **THEN** the transactions it split stay split

### Requirement: When rules run
Rules SHALL be applied, in the same database transaction as the triggering change, to every active transaction when a rule is created, edited, enabled, disabled, deleted or reordered or when `POST /rules/run` is called; to a transaction when it is saved from a parsed email, when it is created through `POST /transactions` and when it is restored after being deleted. A failure while applying SHALL undo the triggering change.

#### Scenario: Backfill on create
- **WHEN** a rule matching merchant `shell` is created and three past transactions match
- **THEN** all three have the rule's changes in the response to the create

#### Scenario: Restored transaction
- **WHEN** a transaction was deleted before a matching rule was created and is then restored
- **THEN** the rule's changes are applied to it by the restore

#### Scenario: Created by hand
- **WHEN** a transaction for merchant `Shell Oil` is created through `POST /transactions` after such a rule exists
- **THEN** the response already shows the rule's changes

#### Scenario: Failure undoes the change
- **WHEN** applying the rules fails while creating a rule
- **THEN** the system responds 500 and the rule is not stored

### Requirement: List rules endpoint
The system SHALL provide `GET /rules`, which responds 200 with `{"rules": [...]}` ordered by position. Each rule SHALL include `id`, `name`, `position`, `enabled`, `conditions`, `actions` and `matched_count`, the number of active transactions that currently match its conditions, whether or not the rule is enabled, not counting parts created by a split.

#### Scenario: Ordered list
- **WHEN** two rules exist
- **THEN** `GET /rules` lists them by position, each with `matched_count`

#### Scenario: No rules
- **WHEN** no rule exists
- **THEN** the system responds 200 with an empty `rules` list

### Requirement: Create rule endpoint
The system SHALL provide `POST /rules`, which accepts `name`, `conditions`, `actions`, optionally `enabled` (default `true`), optionally `position` (default last; otherwise 1 to N+1, shifting later rules down). It SHALL respond 201 with `{"rule": {...}, "result": {"changed": n, "skipped": m}}`, where `changed` is the number of transactions whose fields or existence changed (including parts created by a split) and `skipped` is the number of matching transactions that a split rule left unsplit because they are reviewed or already split.

#### Scenario: Create at the bottom
- **WHEN** two rules exist and a client creates a third without a position
- **THEN** it has position 3

#### Scenario: Create at the top
- **WHEN** a client creates a rule with position 1
- **THEN** it has position 1 and the earlier rules are at positions 2 and 3

#### Scenario: Result counts
- **WHEN** a rule matches ten transactions, two of which have a manually set category that the rule would set
- **THEN** `changed` is 10 and `skipped` is 0

#### Scenario: Split result counts
- **WHEN** a split rule matches ten transactions, two of them reviewed, and each split makes one extra part
- **THEN** `changed` is 16 (eight changed and eight created) and `skipped` is 2

#### Scenario: Rule takes over an edited transaction
- **WHEN** a user renamed a transaction's merchant to `Starbucks` and creates a rule that renames matching merchants and matches that transaction
- **THEN** the transaction no longer has `merchant` pinned and is listed under the rule in `applied_rules`

#### Scenario: Unknown field is rejected
- **WHEN** a client sends `from_transaction_id` or any other field the endpoint does not accept
- **THEN** the system responds 422 and stores nothing

### Requirement: Update rule endpoint
The system SHALL provide `PATCH /rules/{id}`, which accepts any of `name`, `enabled`, `conditions` and `actions`, changes only the fields present, applies the rules, and responds 200 with the same body as creating a rule. An unknown id SHALL give 404 and invalid values 422, in both cases changing nothing. `position` SHALL NOT be accepted here; `PUT /rules/order` changes the order.

#### Scenario: Disable a rule
- **WHEN** a client sends `{"enabled": false}` for a rule
- **THEN** the rule's changes are reverted on its transactions and the rule stays in the list as disabled

#### Scenario: Unknown rule
- **WHEN** no rule has the id
- **THEN** the system responds 404

### Requirement: Delete rule endpoint
The system SHALL provide `DELETE /rules/{id}`, which removes the rule, closes the gap in positions, and responds 200 with `{"changed": n}`. By default the changes the rule made SHALL be reverted, and later rules SHALL be applied in its place. With the query parameter `keep_changes=true` the values the rule set SHALL stay on the transactions and become pinned there, as if the user had set them; a later rule that sets the same field can still overwrite them. An unknown id SHALL give 404 and change nothing. Transactions split by the rule SHALL stay split.

#### Scenario: Delete reverts
- **WHEN** a rule that set category `Gas` on two transactions is deleted
- **THEN** both are uncategorized again

#### Scenario: Delete keeping changes
- **WHEN** the same rule is deleted with `keep_changes=true`
- **THEN** both keep category `Gas`, now listed as pinned and no longer as set by the rule

### Requirement: Reorder rules endpoint
The system SHALL provide `PUT /rules/order`, which accepts `{"ids": [...]}` listing every existing rule id exactly once, sets the positions to match, applies the rules, and responds 200 with `{"rules": [...]}` as for the list. A list that omits, repeats or adds an id SHALL be rejected with 422 and change nothing.

#### Scenario: Reorder
- **WHEN** the ids `[2, 1]` are sent
- **THEN** rule 2 is at position 1 and rule 1 at position 2

#### Scenario: Incomplete list
- **WHEN** only one of two ids is sent
- **THEN** the system responds 422 and the order is unchanged

### Requirement: Preview rule endpoint
The system SHALL provide `POST /rules/preview`, which accepts the fields of a rule (`conditions` and `actions`, with `name` and `enabled` optional), optionally `position` (a new rule's place, default last), optionally `rule_id` (an existing rule that the draft would replace) and responds 200 with `matched` (matching active transactions, not counting split parts), `would_change` (how many transactions would change or be created), `unchanged` (matching transactions the rule would leave as they are because they already have its result), `skipped` (how many matching transactions a split rule would leave unsplit because they are reviewed or already split) and `sample` (up to 5 matching transactions). Every matching transaction SHALL be counted in exactly one of `would_change`, `unchanged` or `skipped`. Each sample item SHALL be a transaction list item plus `outcome` (`changes`, `unchanged` or `skipped`) and `changes`, a list of `{field, before, after}` for each field the rule would change (`merchant`, `category`, `transaction_type`, `notes`, `tags`, `reviewed`), or `{field: "split", before: null, after}` with the number of parts for a split. The sample SHALL list transactions with outcome `changes` first, then `unchanged`, then `skipped`, most recent first within each. It SHALL NOT change anything that is stored. Invalid input SHALL give 422.

#### Scenario: Dry run
- **WHEN** a client previews a rule matching 14 transactions, 3 of them manually edited, 2 already having the rule's result
- **THEN** the response has `matched` 14, `would_change` 12, `unchanged` 2, `skipped` 0 and 5 samples all with outcome `changes`, and no transaction or rule has changed

#### Scenario: Sample shows what changes
- **WHEN** a client previews a rule that sets the category to "Coffee" and a matching transaction is now "Dining"
- **THEN** its sample item has outcome `changes` and `changes` `[{"field": "category", "before": "Dining", "after": "Coffee"}]`

#### Scenario: Preview of an edit
- **WHEN** a client previews a replacement for an existing rule with `rule_id`
- **THEN** the counts and changes reflect the rule as edited, relative to the transactions as they are with the stored rule applied

### Requirement: Run rules endpoint
The system SHALL provide `POST /rules/run`, which applies all rules to all active transactions and responds 200 with `{"changed": n}`.

#### Scenario: Nothing to change
- **WHEN** rules were just applied and a client sends `POST /rules/run`
- **THEN** the system responds 200 with `changed` 0

### Requirement: Rules endpoint availability and errors
The rules endpoints SHALL NOT require authentication and SHALL NOT wait for or be blocked by a refresh in progress. A database failure SHALL give 500 with a `detail` message and change nothing; a `{id}` that is not a positive integer SHALL give 422.

#### Scenario: During a refresh
- **WHEN** a refresh is in progress and a client lists rules
- **THEN** the system does not respond 409

#### Scenario: Database failure
- **WHEN** the database fails while creating a rule
- **THEN** the system responds 500 with a `detail` message and no rule is stored
