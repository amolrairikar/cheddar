## ADDED Requirements

### Requirement: Split group storage
Each transaction SHALL be able to hold a split group identifier that is shared by the transactions that came from one split, and SHALL hold none unless it was split. Splitting a transaction SHALL save all of its parts in one atomic step, so a failure leaves every stored transaction as it was. Opening a database created before splits SHALL add the identifier without removing or changing any stored data, and every existing transaction SHALL have none. Opening an already upgraded database SHALL change nothing.

#### Scenario: Split saved atomically
- **WHEN** saving the second part of a split fails
- **THEN** the first part is unchanged and no new transaction is stored

#### Scenario: Database without split support upgraded
- **WHEN** a database that holds a transaction with edits and tags but no split group column is opened
- **THEN** the transaction is still stored with its values, edits and tags, and has no split group

#### Scenario: Upgrade is repeatable
- **WHEN** the upgraded database is opened again
- **THEN** it opens without error and its data is unchanged
