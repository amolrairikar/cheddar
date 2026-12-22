## ADDED Requirements

### Requirement: Rule storage
The database SHALL store rules, each with a name, an enabled flag, its conditions and actions, a position in the run order and its creation time. Positions SHALL stay the whole numbers 1 to N across creates, deletes and reorders. A rule and the transactions it changes SHALL be saved in one atomic step, so a failure leaves every stored rule and transaction as it was. Opening a database created before rules SHALL add the storage without removing or changing any stored data, and it SHALL hold no rules. Opening an already upgraded database SHALL change nothing.

#### Scenario: Rule saved with its backfill atomically
- **WHEN** applying a new rule to the third matching transaction fails
- **THEN** the rule is not stored and the first two transactions are unchanged

#### Scenario: Database without rules upgraded
- **WHEN** a database that holds transactions with edits and tags but no rules storage is opened
- **THEN** every transaction is still stored with its values, edits and tags, and there are no rules

#### Scenario: Upgrade is repeatable
- **WHEN** the upgraded database is opened again
- **THEN** it opens without error and its data is unchanged

### Requirement: Pinned fields and rule effects storage
Each transaction SHALL record which of its fields the user changed by hand, and, per field (and per tag, for tags), which rule set it. Opening a database created before rules SHALL record every value already present as set by the user, so that a client can offer a rule for it: for each transaction, `merchant` SHALL be pinned if it has an edited merchant, `category` if it has a category, `transaction_type` if it has a type, `notes` if it has notes, `tags` if it has any tag and `reviewed` if it was marked reviewed. No transaction SHALL start with a rule effect. This seeding SHALL happen once, when the storage is added. Transactions deleted by the user SHALL keep their records, so restoring one brings them back. Deleting a rule SHALL remove the records that refer to it.

#### Scenario: Existing edits are recorded
- **WHEN** a database created before rules holds a transaction with category `Groceries` and an edited merchant, and a transaction with no edits, and is opened
- **THEN** the first has `category` and `merchant` pinned, the second has nothing pinned, and neither has a rule effect

#### Scenario: Seeding happens once
- **WHEN** a user clears a category after the upgrade and the database is opened again
- **THEN** the transaction's pinned fields are unchanged by the second open

#### Scenario: Rule deleted
- **WHEN** a rule that set a category on a transaction is deleted
- **THEN** the transaction no longer records that rule

#### Scenario: Restore keeps records
- **WHEN** a transaction with a pinned category is deleted and restored
- **THEN** its category is still pinned

### Requirement: Rules follow category renames and deletions
Renaming a category SHALL update every rule that names it, in field actions and split parts alike, to the new name. Deleting a category SHALL remove it from the rules that name it: a field action's `category` SHALL be dropped, a split part's category SHALL become none, and a rule left with no field action SHALL be disabled but kept so the user can edit it. These changes SHALL be made together with the category change, in one atomic step.

#### Scenario: Rename follows
- **WHEN** category `Dining` is renamed `Restaurants` and a rule sets `Dining`
- **THEN** the rule sets `Restaurants`

#### Scenario: Delete drops the action
- **WHEN** category `Gas` is deleted and a rule's only action is to set `Gas`
- **THEN** the rule is disabled and has no category action

#### Scenario: Split part uncategorized
- **WHEN** category `Shopping` is deleted and a split rule has a part in `Shopping`
- **THEN** that part has no category
