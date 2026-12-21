## ADDED Requirements

### Requirement: Recurrence rule storage
The system SHALL store at most one recurrence rule for a transaction: its frequency, any custom interval or nth weekday, its end condition, its optional amount, its anchor date, and the merchant and direction of the transaction when the rule was set. A rule SHALL be removed when its transaction is permanently removed. Soft-deleting a transaction SHALL keep its rule, and restoring the transaction SHALL make the rule active again unchanged. Setting a rule again SHALL replace the stored one. The table holding rules SHALL be created automatically in a database that lacks it, and opening such a database SHALL NOT change the transactions or any other data already stored.

#### Scenario: Rule persists
- **WHEN** a rule is set on a transaction and the database is opened again
- **THEN** the transaction's rule is the same as when it was set

#### Scenario: Replacement leaves one rule
- **WHEN** a rule is set on a transaction that already has one
- **THEN** only the new rule is stored for it

#### Scenario: Soft delete and restore
- **WHEN** a transaction with a rule is soft-deleted and then restored
- **THEN** its rule is intact, including its anchor date

#### Scenario: Upgrade of an existing database
- **WHEN** a database created before recurrence existed holds transactions and is opened
- **THEN** it has the recurrence tables, every transaction is unchanged, and no transaction has a rule or is a member of one

#### Scenario: Anchor and criteria fixed when set
- **WHEN** a rule is set on a transaction dated 2026-12-14 for merchant `Netflix`, and the transaction's date is later edited to 2026-12-20 and its merchant to `Netflix Inc`
- **THEN** the rule's anchor date is still 2026-12-14 and its merchant is still `Netflix`

### Requirement: Recurring membership storage
The system SHALL store which recurring transaction each transaction is a member of, and which transactions were unlinked from which recurring transaction. A transaction SHALL have at most one membership. Membership and unlinks SHALL be removed with the rule or with either transaction when it is permanently removed, and SHALL be kept when a transaction is soft-deleted. Setting, clearing or replacing a rule, and every change that adds, edits, restores or splits a transaction, SHALL update membership in the same database transaction as the change, so a failure leaves neither applied.

#### Scenario: Membership persists
- **WHEN** a transaction becomes a member and the database is opened again
- **THEN** it is still a member of the same recurring transaction

#### Scenario: Unlink persists
- **WHEN** a member is unlinked and the database is opened again
- **THEN** it is still not a member, and a later matching change does not link it again

#### Scenario: Soft delete keeps membership
- **WHEN** a member is soft-deleted and then restored
- **THEN** it is a member of the same recurring transaction again

#### Scenario: Rule and membership change together
- **WHEN** setting a rule fails part way
- **THEN** neither the rule nor any membership from it is stored
