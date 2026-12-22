## ADDED Requirements

### Requirement: Client edits pin fields
A successful `PATCH /transactions/{id}` that changes `merchant`, `category`, `transaction_type`, `notes`, `tags` or `reviewed` SHALL mark each changed field as set by hand for that transaction, and SHALL clear any record that a rule set it. The mark does not protect the field: the next time rules are applied, a rule that sets the field overwrites it and removes the mark. Setting a field to its current value SHALL NOT pin it. Reverting `merchant` with `null` SHALL pin it as well, because that is also the user's choice; clearing `category`, `transaction_type` or `notes` with `null` SHALL pin them too. `amount` and `transaction_date` SHALL NOT be rule-settable and are never pinned. Changes made by rules SHALL NOT pin anything.

#### Scenario: Edit pins the field
- **WHEN** a client patches a transaction with `{"category": "Groceries"}`
- **THEN** its item lists `category` in `pinned_fields`

#### Scenario: Unchanged value does not pin
- **WHEN** a client patches a transaction with the category it already has
- **THEN** `pinned_fields` does not include `category`

#### Scenario: Other fields not pinned
- **WHEN** a client patches only `amount`
- **THEN** `pinned_fields` does not change

#### Scenario: Rules do not pin
- **WHEN** a rule sets a category on a transaction
- **THEN** `category` is not in its `pinned_fields`

#### Scenario: A rule takes over an edited field
- **WHEN** a client sets a category and a matching rule that sets a category is then applied
- **THEN** `category` is no longer in `pinned_fields`

### Requirement: Values entered when creating a transaction are recorded as set by hand
A transaction created through `POST /transactions` SHALL have `category`, `notes` and `tags` marked as set by hand when the client gave them (a category, non-blank notes, at least one tag), because they are the user's own choice. Its type, merchant, amount, date and account SHALL NOT be marked. Matching rules are applied to the new transaction and overwrite what they set.

#### Scenario: Category given at creation is overwritten by a rule
- **WHEN** a client creates a transaction with category `Auto` and a rule matching it sets `Gas`
- **THEN** its category is `Gas` and `pinned_fields` is `[]`

#### Scenario: Category given at creation, no rule
- **WHEN** a client creates a transaction with category `Auto` and no rule sets a category
- **THEN** its category is `Auto` and `pinned_fields` is `["category"]`

#### Scenario: Nothing given, nothing pinned
- **WHEN** a client creates a transaction with only the required fields
- **THEN** its `pinned_fields` is `[]` and matching rules set its category

### Requirement: Pinned fields and applied rules on transaction items
Every transaction item returned by the transaction endpoints SHALL include `pinned_fields`, the list of fields the user changed by hand and that no rule has set since (a subset of `merchant`, `category`, `transaction_type`, `notes`, `tags`, `reviewed`, in that order), and `applied_rules`, a list of `{"id", "name", "fields"}` for each rule that set a field on the transaction, where `fields` names the fields it set, ordered by rule position. Both SHALL be empty lists when there are none. A split that a rule made SHALL show the rule in `applied_rules` with the field `split`. Responses to creating and restoring a transaction SHALL already include the result of applying the rules.

#### Scenario: Never edited
- **WHEN** a transaction was never edited and no rule matches it
- **THEN** its item has `pinned_fields` `[]` and `applied_rules` `[]`

#### Scenario: Set by a rule
- **WHEN** rule 3, named `Gas stations`, set the category of a transaction
- **THEN** its `applied_rules` is `[{"id": 3, "name": "Gas stations", "fields": ["category"]}]`

#### Scenario: Restored transaction
- **WHEN** a deleted transaction is restored and a rule matches it
- **THEN** the restore result already shows the rule's changes
