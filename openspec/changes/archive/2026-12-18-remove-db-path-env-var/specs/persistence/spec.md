## MODIFIED Requirements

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
- **THEN** the file and the transaction, tag and investment position tables are created

#### Scenario: Existing data preserved
- **WHEN** the database already holds transactions and is opened again
- **THEN** the existing rows are unchanged
