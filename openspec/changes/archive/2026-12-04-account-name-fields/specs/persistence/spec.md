## MODIFIED Requirements

### Requirement: Transaction storage
The system SHALL store each parsed transaction as one row with an original merchant (from `merchant`), original amount (from `amount`), original account name (from `account`), transaction timestamp (from `timestamp`), and the source email ID, which is the Message-ID of the email the transaction was parsed from (or the email's IMAP UID when the email has no Message-ID). The amount SHALL be stored without loss of precision. The source email ID SHALL be required and unique across transactions: saving a transaction whose source email ID is already stored SHALL leave the stored row unchanged and SHALL NOT raise an error or add a row. Each stored transaction SHALL also have an empty category, an empty transaction type and an empty friendly account name. When set, the transaction type SHALL be either `Income` or `Expense`; the database SHALL reject any other value.

#### Scenario: Transaction saved with mapped fields
- **WHEN** a transaction with merchant `Trader Joe's`, amount `-23.45`, account `Chase 1234` and timestamp `2026-10-29T22:01:51+00:00` is saved
- **THEN** one row holds original merchant `Trader Joe's`, original amount `-23.45`, original account name `Chase 1234`, no friendly account name and transaction timestamp `2026-10-29T22:01:51+00:00`

#### Scenario: Source email ID stored
- **WHEN** a transaction parsed from the email with Message-ID `<abc@mail.example.com>` is saved
- **THEN** its row holds the source email ID `<abc@mail.example.com>`

#### Scenario: Same email saved again
- **WHEN** a transaction from the email with Message-ID `<abc@mail.example.com>` is saved, and another transaction with different values from the same email is saved afterwards
- **THEN** one row exists for that source email ID, it holds the first transaction's values, and no error is raised

#### Scenario: Different emails with identical details
- **WHEN** two transactions with the same merchant, amount, account and timestamp come from two emails with different Message-IDs
- **THEN** both are stored as separate rows

#### Scenario: Missing source email ID rejected
- **WHEN** a transaction is saved without a source email ID
- **THEN** the database rejects it

#### Scenario: Category and type start empty
- **WHEN** a transaction is saved
- **THEN** its category and transaction type are empty

#### Scenario: Amount precision preserved
- **WHEN** a transaction with amount `0.10` is saved and read back
- **THEN** the amount is exactly `0.10`

#### Scenario: Invalid transaction type rejected
- **WHEN** a transaction's type is set to a value other than `Income` or `Expense`
- **THEN** the database rejects the change

#### Scenario: Valid transaction type accepted
- **WHEN** a transaction's type is set to `Income`
- **THEN** the change is stored

### Requirement: In-place upgrade of existing databases
Opening a database created before soft deletion, before merchant and amount editing, or before account names were split into original and friendly SHALL add whatever the transactions are missing (the deletion marker, the edited merchant, the edited amount and the friendly account name) and SHALL keep each transaction's stored account as its original account name without removing or changing any stored data. Transactions that had no deletion marker SHALL be active afterwards, existing deletion times SHALL be kept, and transactions that could not previously hold edits SHALL have none. Opening an already upgraded database SHALL change nothing.

#### Scenario: Older database upgraded
- **WHEN** a database whose transactions have no deletion marker and that holds two transactions is opened
- **THEN** both transactions are still stored with their original values and are active

#### Scenario: Database without edit support upgraded
- **WHEN** a database that has deletion markers but no edited values, holding one deleted transaction, is opened
- **THEN** the transaction is still deleted with the same deletion time and has no edited values

#### Scenario: Database with account column upgraded
- **WHEN** a database whose transactions store the account under the name `account` and that holds a transaction for account `Chase 1234` is opened
- **THEN** the transaction's original account name is `Chase 1234` and it has no friendly account name

#### Scenario: Upgrade is repeatable
- **WHEN** an upgraded database is opened again
- **THEN** it opens without error and its data is unchanged
