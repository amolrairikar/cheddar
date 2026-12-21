## Purpose

Lets a client read and extend the list of categories a transaction can be assigned to, so every category in use is a deliberate, consistently spelled choice.

## Requirements

### Requirement: Default categories
The system SHALL provide these categories on a new database, and on an existing one that lacks them. Under the group Expenses: Groceries, Dining, Transport, Shopping, Utilities, Entertainment, Health & Wellness, Travel, Mortgage/Rent, Gas, Medical, Miscellaneous, Alcohol & Bars, Auto and Streaming. Under the group Income: Paycheck, Bonus and Stock Plan. Each SHALL have a color. The system SHALL NOT provide Bills & Utilities, Health, Home, Income or Transfer as defaults. The system SHALL also provide every category already assigned to a stored transaction, including deleted ones, so no stored category is missing from the list; one that is not otherwise in the list SHALL be under the group Expenses. Categories that differ only in letter case SHALL be one category.

#### Scenario: New database
- **WHEN** a client sends `GET /categories` against a new database
- **THEN** the list holds the eighteen default categories, each with a color, fifteen under Expenses and `Paycheck`, `Bonus` and `Stock Plan` under Income, and does not hold Bills & Utilities, Health, Home, Income or Transfer

#### Scenario: Existing category kept
- **WHEN** an older database holds a transaction with category `Gifts` and a client sends `GET /categories`
- **THEN** the list holds `Gifts` under Expenses as well as the defaults

#### Scenario: Old default migrated on an existing database
- **WHEN** an older database holds a transaction with category `Home`, is opened by this version and a client sends `GET /categories`
- **THEN** the list holds `Mortgage/Rent` with a transaction count of 1 and does not hold `Home`

#### Scenario: Case variants merged
- **WHEN** an older database holds transactions with categories `Travel` and `travel`
- **THEN** the list holds one `Travel` category

### Requirement: List categories endpoint
The system SHALL provide a `GET /categories` endpoint that responds 200 with a JSON body containing a `categories` list. Each item SHALL contain `name`, `color`, `group` and `transaction_count`, where `color` is a `#rrggbb` string or `null` when none is set, `group` is `Income` or `Expenses`, and `transaction_count` is the number of active, not deleted, transactions in that category. Items SHALL be ordered by name, ignoring case, regardless of group. The endpoint SHALL NOT require authentication.

#### Scenario: Categories listed
- **WHEN** a client sends `GET /categories`
- **THEN** the system responds 200 and `categories` holds each category with its `name`, `color`, `group` and `transaction_count`, ordered by name

#### Scenario: Transactions counted
- **WHEN** category `Dining` has three active transactions and one deleted one
- **THEN** its item has `transaction_count` 3

#### Scenario: Category without a color
- **WHEN** a category has no color
- **THEN** its item has `color` `null` and still has its `group`

#### Scenario: Database failure on list
- **WHEN** the database cannot be opened and a client sends `GET /categories`
- **THEN** the system responds 500 with a `detail` message

### Requirement: Create category endpoint
The system SHALL provide a `POST /categories` endpoint that accepts a JSON object with `name`, `group` and an optional `color`, adds the category and responds 201 with the new item in the same form as a list item. `name` SHALL be a string that is non-blank after surrounding whitespace is removed and at most 50 characters, and SHALL be stored as trimmed. `group` SHALL be required and SHALL be exactly `Income` or `Expenses`. `color` SHALL be `null`, omitted, or a `#rrggbb` hex string. The system SHALL respond 409 with `detail` `category already exists` when a category with the same name, ignoring case, exists in either group, and SHALL NOT change the existing one. It SHALL respond 422, adding nothing, when the body is missing or is not a JSON object, contains a field other than `name`, `group` and `color`, omits `group`, or holds an invalid value. It SHALL respond 500 with a `detail` message when the database fails. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Category created
- **WHEN** a client sends `POST /categories` with `{"name": "  Pets  ", "group": "Expenses", "color": "#a35fb5"}`
- **THEN** the system responds 201 with `{"name": "Pets", "color": "#a35fb5", "group": "Expenses", "transaction_count": 0}` and later `GET /categories` lists it

#### Scenario: Color omitted
- **WHEN** a client sends `{"name": "Pets", "group": "Expenses"}`
- **THEN** the system responds 201 with `color` `null`

#### Scenario: Income category created
- **WHEN** a client sends `{"name": "Interest", "group": "Income"}`
- **THEN** the system responds 201 with `color` `null` and `group` `Income`

#### Scenario: Group missing
- **WHEN** a client sends `{"name": "Pets"}`
- **THEN** the system responds 422 and no category is added

#### Scenario: Duplicate name
- **WHEN** category `Travel` exists under Expenses and a client sends `{"name": "travel", "group": "Income"}`
- **THEN** the system responds 409 with `detail` `category already exists` and the existing category is unchanged

#### Scenario: Invalid value
- **WHEN** a client sends `{"name": "   ", "group": "Expenses"}`, a name longer than 50 characters, `{"name": "Pets", "group": "Expenses", "color": "red"}`, `{"name": "Pets", "group": "Other"}`, `{"name": "Pets", "group": "income"}` or `{"name": "Pets", "group": "Expenses", "id": 1}`
- **THEN** the system responds 422 and no category is added

#### Scenario: Database failure on create
- **WHEN** the database fails while adding a category
- **THEN** the system responds 500 with a `detail` message and no category is added

### Requirement: Cross-origin category access
The system SHALL let a browser page served from a loopback origin read, create, update and delete categories, under the same cross-origin rule as the other endpoints.

#### Scenario: Category creation allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `POST` on `/categories`
- **THEN** the response lists `POST` as an allowed method

#### Scenario: Category update and delete allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `PATCH` or `DELETE` on `/categories/Dining`
- **THEN** the response lists that method as allowed

### Requirement: Update category endpoint
The system SHALL provide a `PATCH /categories/{name}` endpoint that changes a category's `name` and `color`. `{name}` is the category's name, URL-encoded, matched ignoring case, and MAY contain `/`. The body SHALL be a JSON object with `name`, `color` or both; `name` SHALL follow the rules for creating a category and be stored as trimmed, and `color` SHALL be a `#rrggbb` string or `null`, which removes the color. The endpoint SHALL NOT change a category's group. It SHALL respond 200 with the updated item in the same form as a list item. When the name changes, the system SHALL change the category on every transaction that has it, deleted ones included, to the new name, in the same step as the rename. It SHALL respond 404 with `detail` `category not found` when no such category exists. It SHALL respond 409 with `detail` `category already exists` when the new name matches a different category ignoring case; changing only the letter case of a category's own name SHALL be allowed. It SHALL respond 422, changing nothing, when the body is missing, is not a JSON object, is empty, contains a field other than `name` and `color` (including `group`), or holds an invalid value. It SHALL respond 500 with a `detail` message when the database fails, changing nothing. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Color changed
- **WHEN** a client sends `PATCH /categories/Dining` with `{"color": "#112233"}`
- **THEN** the system responds 200 with `Dining` in color `#112233` and its group and transactions unchanged

#### Scenario: Category renamed
- **WHEN** a client sends `PATCH /categories/Dining` with `{"name": "Eating Out"}` and 5 transactions, 1 of them deleted, are in `Dining`
- **THEN** the system responds 200 with `Eating Out`, all 5 transactions have category `Eating Out`, and `GET /categories` no longer lists `Dining`

#### Scenario: Name with a slash
- **WHEN** a client sends `PATCH /categories/Mortgage%2FRent` with `{"color": "#112233"}`
- **THEN** the system responds 200 and `Mortgage/Rent` has that color

#### Scenario: Case-only rename
- **WHEN** a client sends `PATCH /categories/travel` with `{"name": "Trips"}`, then `PATCH /categories/trips` with `{"name": "TRIPS"}`
- **THEN** both respond 200

#### Scenario: Name taken
- **WHEN** a client sends `PATCH /categories/Dining` with `{"name": "travel"}` while `Travel` exists
- **THEN** the system responds 409 with `detail` `category already exists` and nothing changes

#### Scenario: Unknown category
- **WHEN** a client sends `PATCH /categories/Nothing` with `{"color": "#112233"}`
- **THEN** the system responds 404 with `detail` `category not found`

#### Scenario: Group cannot change
- **WHEN** a client sends `PATCH /categories/Dining` with `{"group": "Income"}` or `{"name": "Dining", "group": "Expenses"}`
- **THEN** the system responds 422 and nothing changes

#### Scenario: Invalid value
- **WHEN** a client sends `{}`, `{"name": "   "}`, a name longer than 50 characters or `{"color": "red"}`
- **THEN** the system responds 422 and nothing changes

#### Scenario: Database failure on update
- **WHEN** the database fails while renaming a category
- **THEN** the system responds 500 with a `detail` message and neither the category nor any transaction is changed

### Requirement: Delete category endpoint
The system SHALL provide a `DELETE /categories/{name}` endpoint that removes a category. `{name}` is matched as for updating. It SHALL respond 204 with no body. The system SHALL set the category of every transaction that has it, deleted ones included, to none, so they become uncategorized, in the same step as the removal. It SHALL respond 404 with `detail` `category not found` when no such category exists, and 500 with a `detail` message, changing nothing, when the database fails. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Category deleted
- **WHEN** a client sends `DELETE /categories/Streaming` and 11 transactions are in `Streaming`
- **THEN** the system responds 204, `GET /categories` no longer lists `Streaming`, and those 11 transactions have no category

#### Scenario: Default stays deleted
- **WHEN** `Streaming` was deleted and the API restarts
- **THEN** `GET /categories` does not list `Streaming`

#### Scenario: Unknown category
- **WHEN** a client sends `DELETE /categories/Nothing`
- **THEN** the system responds 404 with `detail` `category not found`

#### Scenario: Database failure on delete
- **WHEN** the database fails while deleting a category
- **THEN** the system responds 500 with a `detail` message and neither the category nor any transaction is changed
