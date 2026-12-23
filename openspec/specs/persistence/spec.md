## Purpose

Stores parsed transactions and investment positions in a local SQLite database so they survive beyond a single refresh and can be categorized, tagged and queried later.

## Requirements

### Requirement: Database location and creation
The system SHALL store data in the SQLite database file `cheddar.db` in the API's working directory. No environment variable SHALL change the file's name or location. In the Compose stack the file SHALL be on the persistent database volume. If the file or its tables do not exist, the system SHALL create them automatically. Opening an existing database SHALL NOT remove or alter data already stored.

#### Scenario: Default location
- **WHEN** the API stores data
- **THEN** the database is `cheddar.db` in its working directory

#### Scenario: Custom location
- **WHEN** `CHEDDAR_DB_PATH` is set to `/data/money.db`
- **THEN** the database is still `cheddar.db` and `/data/money.db` is not created

#### Scenario: Compose database location
- **WHEN** the API stores data in the Compose stack
- **THEN** the database is `/data/cheddar.db` on the persistent volume

#### Scenario: First use creates tables
- **WHEN** the database file does not exist and data is saved
- **THEN** the file and the transaction, tag, category and investment position tables are created

#### Scenario: Existing data preserved
- **WHEN** the database already holds transactions and is opened again
- **THEN** the existing rows are unchanged

### Requirement: Transaction storage
The system SHALL store each parsed transaction as one row with an original merchant (from `merchant`), original amount (from `amount`), original account name (from `account`), transaction timestamp (from `timestamp`), and the source email ID, which is the Message-ID of the email the transaction was parsed from (or the email's IMAP UID when the email has no Message-ID). The amount SHALL be stored without loss of precision. Saving a parsed transaction SHALL require a source email ID. A source email ID SHALL be unique across the transactions that have one: saving a transaction whose source email ID is already stored SHALL leave the stored row unchanged and SHALL NOT raise an error or add a row. A transaction created by hand has no source email ID, and any number of such transactions MAY be stored. Each stored transaction SHALL also have an empty category, an empty transaction type and an empty friendly account name. When set, the transaction type SHALL be either `Income` or `Expense`; the database SHALL reject any other value.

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
- **WHEN** a parsed transaction is saved without a source email ID
- **THEN** it is rejected and no row is added

#### Scenario: Transactions without a source email
- **WHEN** two transactions created by hand are stored
- **THEN** both rows exist and neither has a source email ID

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

### Requirement: Transaction tags
The system SHALL allow a stored transaction to have any number of tags, each a text value. A transaction SHALL NOT have the same tag twice. A newly saved transaction SHALL have no tags. Deleting a transaction SHALL delete its tags.

#### Scenario: New transaction has no tags
- **WHEN** a transaction is saved
- **THEN** it has no tags

#### Scenario: Multiple tags
- **WHEN** the tags `vacation` and `shared` are added to one transaction
- **THEN** the transaction has both tags

#### Scenario: Duplicate tag rejected
- **WHEN** the tag `vacation` is added twice to the same transaction
- **THEN** the database rejects the second addition

#### Scenario: Tags removed with transaction
- **WHEN** a transaction with tags is deleted
- **THEN** its tags are deleted too

### Requirement: Investment position storage
The system SHALL store each position of a parsed position summary as one row holding its ticker, quantity, price, value, account, account type and snapshot date, as given. Quantity, price and value SHALL be stored without loss of precision. A position SHALL be identified by its account, ticker and snapshot date: saving a position that matches a stored one SHALL replace the stored values rather than add a row. The summary's account balance SHALL NOT be stored.

#### Scenario: Positions saved
- **WHEN** a position summary with two positions is saved
- **THEN** two rows exist, each with the position's ticker, quantity, price, value, account, account type and snapshot date

#### Scenario: Re-saving the same position
- **WHEN** a position for account `Fidelity 5678`, ticker `VTI` and snapshot date `2026-10-29` is saved twice, the second time with a different price
- **THEN** one row exists for it and it holds the second price

#### Scenario: Same ticker on another date
- **WHEN** a position for the same account and ticker is saved with a different snapshot date
- **THEN** both rows exist

#### Scenario: Decimal precision preserved
- **WHEN** a position with quantity `10.5000` is saved and read back
- **THEN** the quantity is exactly `10.5000`

### Requirement: Atomic saves
The system SHALL save all results of a refresh as a single unit: either every transaction and position from that refresh is stored, or none is.

#### Scenario: Failure rolls back
- **WHEN** saving the third of three transactions fails
- **THEN** none of the three transactions is stored

### Requirement: Soft deletion of transactions
The system SHALL support marking a stored transaction as deleted without removing it. A deleted transaction SHALL record the UTC time it was deleted; an active transaction SHALL have no deletion time. Marking a transaction deleted SHALL leave all its other values, its tags and its source email ID unchanged. Marking an already deleted transaction deleted SHALL NOT change its recorded deletion time. A newly saved transaction SHALL be active.

#### Scenario: New transaction is active
- **WHEN** a transaction is saved
- **THEN** it has no deletion time

#### Scenario: Transaction soft-deleted
- **WHEN** a stored transaction with tags is marked deleted
- **THEN** its row still exists with all original values and tags, and it has a deletion time

#### Scenario: Deleting twice
- **WHEN** a deleted transaction is marked deleted again
- **THEN** its deletion time is unchanged

#### Scenario: Soft-deleted transaction not re-imported
- **WHEN** a transaction is soft-deleted and a transaction from the same source email is saved again
- **THEN** no row is added and the transaction stays deleted

### Requirement: In-place upgrade of existing databases
Opening a database created before soft deletion, before merchant and amount editing, before account names were split into original and friendly, before review status, notes and edited dates, or before categories were stored SHALL add whatever is missing (the deletion marker, the edited merchant, the edited amount, the friendly account name, the review status, the notes, the edited date and the category list) and SHALL keep each transaction's stored account as its original account name, without removing or changing any stored data. Opening a database that requires a source email ID on every transaction SHALL relax that, keeping every transaction, its tags, its deletion time and its edits exactly as stored, so that transactions created by hand can be added. Transactions that had no deletion marker SHALL be active afterwards, existing deletion times SHALL be kept, transactions that could not previously hold edits SHALL have none, and every existing transaction SHALL need review and have no notes and no edited date. Opening an already upgraded database SHALL change nothing.

#### Scenario: Older database upgraded
- **WHEN** a database whose transactions have no deletion marker and that holds two transactions is opened
- **THEN** both transactions are still stored with their original values and are active

#### Scenario: Database without edit support upgraded
- **WHEN** a database that has deletion markers but no edited values, holding one deleted transaction, is opened
- **THEN** the transaction is still deleted with the same deletion time and has no edited values

#### Scenario: Database with account column upgraded
- **WHEN** a database whose transactions store the account under the name `account` and that holds a transaction for account `Chase 1234` is opened
- **THEN** the transaction's original account name is `Chase 1234` and it has no friendly account name

#### Scenario: Database without review support upgraded
- **WHEN** a database that holds a transaction with no review status, notes or edited date is opened
- **THEN** the transaction is still stored with its values, needs review, and has no notes and no edited date

#### Scenario: Required source email ID relaxed
- **WHEN** a database that requires a source email ID holds two transactions, one of them deleted and edited and with tags, and is opened
- **THEN** both transactions keep their source email IDs, values, edits, deletion time and tags, and a transaction without a source email ID can then be stored

#### Scenario: Upgrade is repeatable
- **WHEN** an upgraded database is opened again
- **THEN** it opens without error and its data is unchanged

### Requirement: Edited merchant and amount
The system SHALL allow a stored transaction to hold an edited merchant and an edited amount separately from its original merchant and original amount. Setting or clearing an edited value SHALL NOT change the original values. A newly saved transaction SHALL have no edited values. The edited amount SHALL be stored without loss of precision. Saving another transaction from the same source email SHALL NOT change any edited value, category, transaction type or tag.

#### Scenario: New transaction is unedited
- **WHEN** a transaction is saved
- **THEN** it has no edited merchant and no edited amount

#### Scenario: Originals preserved
- **WHEN** a transaction's merchant and amount are edited
- **THEN** its original merchant and original amount are unchanged

#### Scenario: Edits survive re-import
- **WHEN** a transaction is edited and a transaction from the same source email is saved again
- **THEN** no row is added and the edited values, category, transaction type and tags are unchanged

### Requirement: Investment account friendly names
The system SHALL store at most one friendly name per investment account, identified by the account's name as stored on its positions. A friendly name SHALL be a non-empty text. Setting a friendly name for an account that already has one SHALL replace it, and clearing it SHALL remove it so that the account has none. Friendly names SHALL be kept separately from positions: saving, replacing or adding positions SHALL NOT change, add or remove any friendly name. Opening a database that has no friendly name storage SHALL add it without removing or changing any stored data, and opening an already upgraded database SHALL change nothing.

#### Scenario: Name set
- **WHEN** the friendly name `Roth IRA` is set for account `Fidelity 1234`
- **THEN** that account's friendly name is `Roth IRA`

#### Scenario: Name replaced
- **WHEN** account `Fidelity 1234` has the friendly name `Roth IRA` and `Brokerage` is set
- **THEN** its friendly name is `Brokerage` and only one name is stored for it

#### Scenario: Name cleared
- **WHEN** the friendly name of account `Fidelity 1234` is cleared
- **THEN** the account has no friendly name

#### Scenario: Positions re-saved
- **WHEN** account `Fidelity 1234` has a friendly name and a new position summary for it is saved, including a position that replaces a stored one
- **THEN** its friendly name is unchanged

#### Scenario: Older database upgraded
- **WHEN** a database created before friendly names that holds positions is opened
- **THEN** the positions are unchanged and no account has a friendly name

### Requirement: Review status, notes and edited date
The system SHALL allow a stored transaction to record that it has been reviewed, to hold free-text notes, and to hold an edited date separately from its transaction timestamp. A newly saved transaction SHALL need review and SHALL have no notes and no edited date. Marking a transaction reviewed SHALL record the UTC time it was marked, and returning it to needing review SHALL remove that time. Setting or clearing notes or the edited date SHALL NOT change the transaction timestamp or any other value. Saving another transaction from the same source email SHALL NOT change a transaction's review status, notes or edited date, and soft deletion and restoration SHALL NOT change them.

#### Scenario: New transaction needs review
- **WHEN** a transaction is saved
- **THEN** it needs review, has no notes and has no edited date

#### Scenario: Reviewed time recorded
- **WHEN** a transaction is marked reviewed
- **THEN** it records the UTC time it was marked, and returning it to needing review removes that time

#### Scenario: Timestamp preserved
- **WHEN** a transaction's edited date is set
- **THEN** its transaction timestamp is unchanged

#### Scenario: Survives re-import
- **WHEN** a reviewed transaction with notes and an edited date is edited and a transaction from the same source email is saved again
- **THEN** no row is added and its review status, notes and edited date are unchanged

#### Scenario: Survives deletion
- **WHEN** a reviewed transaction with notes is soft-deleted and later restored
- **THEN** it is still reviewed and its notes are unchanged

### Requirement: Categories storage
The system SHALL store a list of categories, each a name with a group, `Income` or `Expenses`, and an optional `#rrggbb` color. Names SHALL be unique ignoring letter case, across both groups. A database SHALL be given each default category once: a new database SHALL hold the default categories Groceries, Dining, Transport, Shopping, Utilities, Entertainment, Health & Wellness, Travel, Mortgage/Rent, Gas, Medical, Miscellaneous, Alcohol & Bars, Auto and Streaming under Expenses, and Paycheck, Bonus and Stock Plan under Income, each with a color, and opening a database SHALL add any default it has not been given before, without changing a category that is present, including its group. A default that was deleted or renamed SHALL NOT be added again. The first time a database is opened by this version, its original default categories SHALL be migrated as specified in the requirement "Migrating the original defaults". Opening a database SHALL NOT otherwise remove or rename a category that is not a default. Opening a database created before groups existed SHALL place every category already in it under Expenses. Opening a database SHALL also add every category assigned to a stored transaction, including deleted ones, that is not already in the list, under Expenses. A category SHALL NOT be removed or renamed by editing transactions. Renaming or deleting a category through the category API changes the transactions that have it as specified in the requirement "Renaming and deleting categories"; no other change to the list changes a transaction's stored category.

#### Scenario: Defaults provided
- **WHEN** a new database is opened
- **THEN** it holds the eighteen default categories, each with a color, fifteen under Expenses and three under Income

#### Scenario: Names unique ignoring case
- **WHEN** a category `travel` is added while `Travel` exists
- **THEN** the database rejects the addition

#### Scenario: Names unique across groups
- **WHEN** a category `Bonus` is added under Expenses while `Bonus` exists under Income
- **THEN** the database rejects the addition

#### Scenario: Used categories added on open
- **WHEN** a database holds a transaction with category `Gifts`, which is not in the list, and is opened
- **THEN** `Gifts` is in the list under Expenses without a color

#### Scenario: Customized default kept
- **WHEN** the color of `Dining` was changed and the database is opened again
- **THEN** `Dining` keeps its changed color and its group

#### Scenario: Other categories kept
- **WHEN** a database created earlier holds the category `Gifts` and is opened
- **THEN** `Gifts` is still in the list under Expenses with its transactions

#### Scenario: Database without groups upgraded
- **WHEN** a database created before groups existed holds the categories `Dining` and `Income` and is opened
- **THEN** both are in the list under Expenses, and `Paycheck`, `Bonus` and `Stock Plan` are added under Income

#### Scenario: Deleted default not added again
- **WHEN** the default category `Streaming` was deleted and the database is opened again
- **THEN** `Streaming` is not in the list

#### Scenario: Renamed default not added again
- **WHEN** the default category `Dining` was renamed to `Eating Out` and the database is opened again
- **THEN** the list holds `Eating Out` and no `Dining`

#### Scenario: Existing name wins over an Income default
- **WHEN** a database holds a category `Bonus` under Expenses and is opened
- **THEN** `Bonus` stays under Expenses and no second `Bonus` is added

### Requirement: Restoring deleted transactions
The system SHALL support making a soft-deleted transaction active again by removing its deletion time. Restoring SHALL leave all the transaction's other values, tags and source email ID unchanged. Restoring an active transaction SHALL change nothing.

#### Scenario: Transaction restored
- **WHEN** a soft-deleted transaction with tags and edits is restored
- **THEN** it has no deletion time and all its values, edits and tags are unchanged

#### Scenario: Restoring an active transaction
- **WHEN** an active transaction is restored
- **THEN** nothing about it changes

### Requirement: Renaming and deleting categories
The system SHALL support renaming a category, which SHALL set the category of every transaction that has it, active and deleted, to the new name. It SHALL support deleting a category, which SHALL set the category of every transaction that has it, active and deleted, to none. Either change SHALL be made together with the change to the list, so that if it fails neither is applied. A category's group SHALL NOT change. Renaming or deleting a category SHALL NOT change any other value of a transaction, including whether it is reviewed.

#### Scenario: Rename moves transactions
- **WHEN** `Dining` is renamed to `Eating Out` and 5 transactions, one of them deleted, have category `Dining`
- **THEN** all 5 have category `Eating Out` and nothing else about them changes

#### Scenario: Delete uncategorizes transactions
- **WHEN** `Streaming` is deleted and 11 transactions have category `Streaming`
- **THEN** those 11 have no category and `Streaming` is not in the list

#### Scenario: Failure changes nothing
- **WHEN** the database fails while `Dining` is being renamed
- **THEN** `Dining` is still in the list and every transaction keeps category `Dining`

### Requirement: Migrating the original defaults
The first time a database is opened by this version, the system SHALL migrate the categories that were the original defaults, matching names ignoring letter case. `Bills & Utilities` SHALL become `Utilities`, `Health` SHALL become `Health & Wellness` and `Home` SHALL become `Mortgage/Rent`: when the new name is not in the list, the old category SHALL be renamed and keep its color and group, and when it is, the old category SHALL be removed; either way every transaction in the old category, deleted ones included, SHALL be moved to the new name. `Income` and `Transfer` SHALL be removed and every transaction in them, deleted ones included, SHALL be left with no category. The migration SHALL be recorded in the database in the same step, so that it runs once and a category created later under an old name is not migrated, and if it fails nothing SHALL be changed or recorded. It SHALL change no other value of a transaction, including whether it is reviewed. A database with none of the old categories SHALL only have the migration recorded.

#### Scenario: Old default renamed
- **WHEN** a database holds `Bills & Utilities` with color `#123456` and 4 transactions, and no `Utilities`, and is opened
- **THEN** it holds `Utilities` with color `#123456` and those 4 transactions, and no `Bills & Utilities`

#### Scenario: Old default merged into a new one
- **WHEN** a database holds both `Home` with 3 transactions and `Mortgage/Rent` with 2, and is opened
- **THEN** it holds `Mortgage/Rent` with all 5 transactions and no `Home`

#### Scenario: Different letter case
- **WHEN** a database holds `health` with transactions and is opened
- **THEN** its transactions are in `Health & Wellness`

#### Scenario: Categories without a replacement removed
- **WHEN** a database holds `Income` with 5 transactions and `Transfer` with 2, one of them deleted, and is opened
- **THEN** neither category is in the list and those 7 transactions have no category

#### Scenario: Runs once
- **WHEN** a migrated database has a category `Home` created by the user and is opened again
- **THEN** `Home` is still in the list

#### Scenario: Deleted transactions follow
- **WHEN** a deleted transaction is in `Health` and the database is opened
- **THEN** it is in `Health & Wellness` and restoring it keeps that category

#### Scenario: Failure changes nothing
- **WHEN** the database fails during the migration
- **THEN** no category or transaction is changed and the migration is not recorded, so it is tried again on the next open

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

### Requirement: Data belongs to the user
Every transaction, investment position, investment account name, category and rule stored while a user exists SHALL carry that user's `user_id`. Creating the user SHALL also assign records already stored, such as the default categories, in one step with saving the user. The database SHALL refuse a record whose `user_id` matches no user.

#### Scenario: Unknown user
- **WHEN** a record is written with a `user_id` that belongs to no user
- **THEN** the write fails and nothing changes

#### Scenario: Default categories
- **WHEN** the user is created in a new database
- **THEN** every default category carries the `user_id`

#### Scenario: New data
- **WHEN** a refresh or a manual action stores a record after onboarding
- **THEN** it carries the `user_id`
