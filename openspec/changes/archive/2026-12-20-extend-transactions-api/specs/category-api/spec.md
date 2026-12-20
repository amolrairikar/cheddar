## Purpose

Lets a client read and extend the list of categories a transaction can be assigned to, so every category in use is a deliberate, consistently spelled choice.

## ADDED Requirements

### Requirement: Default categories
The system SHALL provide these categories on a new database, and on an existing one that lacks them: Groceries, Dining, Transport, Shopping, Bills & Utilities, Entertainment, Health, Travel, Home, Income and Transfer. Each SHALL have a color. The system SHALL also provide every category already assigned to a stored transaction, including deleted ones, so no stored category is missing from the list. Categories that differ only in letter case SHALL be one category.

#### Scenario: New database
- **WHEN** a client sends `GET /categories` against a new database
- **THEN** the list holds the eleven default categories, each with a color

#### Scenario: Existing category kept
- **WHEN** an older database holds a transaction with category `Gifts` and a client sends `GET /categories`
- **THEN** the list holds `Gifts` as well as the defaults

#### Scenario: Case variants merged
- **WHEN** an older database holds transactions with categories `Travel` and `travel`
- **THEN** the list holds one `Travel` category

### Requirement: List categories endpoint
The system SHALL provide a `GET /categories` endpoint that responds 200 with a JSON body containing a `categories` list. Each item SHALL contain `name` and `color`, where `color` is a `#rrggbb` string or `null` when none is set. Items SHALL be ordered by name, ignoring case. The endpoint SHALL NOT require authentication.

#### Scenario: Categories listed
- **WHEN** a client sends `GET /categories`
- **THEN** the system responds 200 and `categories` holds each category with its `name` and `color`, ordered by name

#### Scenario: Category without a color
- **WHEN** a category has no color
- **THEN** its item has `color` `null`

#### Scenario: Database failure on list
- **WHEN** the database cannot be opened and a client sends `GET /categories`
- **THEN** the system responds 500 with a `detail` message

### Requirement: Create category endpoint
The system SHALL provide a `POST /categories` endpoint that accepts a JSON object with `name` and an optional `color`, adds the category and responds 201 with the new item in the same form as a list item. `name` SHALL be a string that is non-blank after surrounding whitespace is removed and at most 50 characters, and SHALL be stored as trimmed. `color` SHALL be `null`, omitted, or a `#rrggbb` hex string. The system SHALL respond 409 with `detail` `category already exists` when a category with the same name, ignoring case, exists, and SHALL NOT change the existing one. It SHALL respond 422, adding nothing, when the body is missing or is not a JSON object, contains a field other than `name` and `color`, or holds an invalid value. It SHALL respond 500 with a `detail` message when the database fails. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Category created
- **WHEN** a client sends `POST /categories` with `{"name": "  Pets  ", "color": "#a35fb5"}`
- **THEN** the system responds 201 with `{"name": "Pets", "color": "#a35fb5"}` and later `GET /categories` lists it

#### Scenario: Color omitted
- **WHEN** a client sends `{"name": "Pets"}`
- **THEN** the system responds 201 with `color` `null`

#### Scenario: Duplicate name
- **WHEN** category `Travel` exists and a client sends `{"name": "travel"}`
- **THEN** the system responds 409 with `detail` `category already exists` and the existing category is unchanged

#### Scenario: Invalid value
- **WHEN** a client sends `{"name": "   "}`, a name longer than 50 characters, `{"name": "Pets", "color": "red"}` or `{"name": "Pets", "id": 1}`
- **THEN** the system responds 422 and no category is added

#### Scenario: Database failure on create
- **WHEN** the database fails while adding a category
- **THEN** the system responds 500 with a `detail` message and no category is added

### Requirement: Cross-origin category access
The system SHALL let a browser page served from a loopback origin read and create categories, under the same cross-origin rule as the other endpoints.

#### Scenario: Category creation allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `POST` on `/categories`
- **THEN** the response lists `POST` as an allowed method
