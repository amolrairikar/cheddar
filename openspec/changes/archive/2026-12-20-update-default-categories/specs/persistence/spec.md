## MODIFIED Requirements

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

## ADDED Requirements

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
