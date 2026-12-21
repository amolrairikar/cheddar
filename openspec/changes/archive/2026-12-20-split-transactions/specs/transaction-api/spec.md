## ADDED Requirements

### Requirement: Split transaction endpoint
The system SHALL provide a `POST /transactions/{id}/split` endpoint that accepts a JSON object `{"parts": [...]}` with 2 to 20 parts and splits one active transaction into that many transactions. Each part SHALL have `merchant` (non-blank), `amount` (a finite decimal of at most 20 digits, signed as for `PATCH /transactions/{id}`), `transaction_type` (`Income` or `Expense`) and `transaction_date` (`YYYY-MM-DD`), and MAY have `category` (the name of an existing category, matched ignoring case and stored with the category's own spelling), `tags` (a list of non-blank strings, a repeated tag stored once) and `notes` (at most 2000 characters, empty after trimming meaning none). The amounts of the parts SHALL add up exactly to the transaction's current `amount`. The first part SHALL update the existing transaction, which keeps its `id`, `original_merchant`, `original_amount`, account names, `transaction_timestamp`, `manual` value and review status. Every other part SHALL be created as a new transaction on the same account, with its `original_merchant`, `original_amount` and `transaction_timestamp` taken from the part, needing review and with `manual` `true`. All parts SHALL share one new `split_group_id`. The endpoint SHALL respond 200 with `{"transactions": [...]}` holding every resulting transaction in the form of a list item, in the order of the request. It SHALL either save every part or change nothing. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Transaction split in two
- **WHEN** active transaction 1 has the amount `-184.32` and a client sends `{"parts": [{"merchant": "Whole Foods", "amount": "-120.00", "transaction_type": "Expense", "transaction_date": "2026-12-18", "category": "Groceries"}, {"merchant": "Whole Foods", "amount": "-64.32", "transaction_type": "Expense", "transaction_date": "2026-12-18", "category": "Alcohol & Bars", "tags": ["party"]}]}`
- **THEN** the system responds 200 with two transactions, the first with `id` 1 and `amount` `-120.00`, the second with a new `id`, `amount` `-64.32`, category `Alcohol & Bars` and tag `party`, and both with the same non-null `split_group_id`

#### Scenario: First part keeps the original
- **WHEN** a parsed transaction for account `Chase 1234` with original merchant `WHOLEFDS MKT` is split
- **THEN** the first part still has `original_merchant` `WHOLEFDS MKT`, `original_amount` and `manual` `false`, and the new parts have `original_account_name` `Chase 1234`, `reviewed` `false` and `manual` `true`

#### Scenario: More than two parts
- **WHEN** a client splits a transaction of `-90.00` into three parts of `-30.00`
- **THEN** the system responds 200 with three transactions that share one `split_group_id`

#### Scenario: Parts carry their own attributes
- **WHEN** the parts have different merchants, dates, types, categories, tags and notes
- **THEN** each resulting transaction shows its own values for them

#### Scenario: Amounts do not add up
- **WHEN** the amounts of the parts do not add up to the transaction's amount
- **THEN** the system responds 422 and no transaction is changed or created

#### Scenario: Unknown category
- **WHEN** one part names a category that does not exist
- **THEN** the system responds 422 and no transaction is changed or created

#### Scenario: Wrong number of parts
- **WHEN** a client sends one part, or more than 20 parts
- **THEN** the system responds 422 and no transaction is changed or created

#### Scenario: Missing or deleted transaction
- **WHEN** no transaction with the id exists, or it is deleted
- **THEN** the system responds 404 and nothing is created

#### Scenario: Database failure
- **WHEN** the database fails while saving the parts
- **THEN** the system responds 500 with a `detail` message and no transaction is changed or created

#### Scenario: Split during a refresh
- **WHEN** a refresh is in progress and a client splits a transaction
- **THEN** the system does not respond 409 and processes the split

### Requirement: Split group on transaction items
Every transaction item returned by the transaction endpoints SHALL include `split_group_id`, a string shared by all transactions that came from the same split, or `null` for a transaction that is not part of a split. `split_group_id` SHALL be non-null only while at least two active transactions share it, so a transaction whose other parts are deleted no longer counts as split, and counts as split again if they are restored.

#### Scenario: Not split
- **WHEN** a transaction was never split
- **THEN** its list item has `split_group_id` `null`

#### Scenario: Other parts deleted
- **WHEN** a transaction was split in two and the second part is deleted
- **THEN** the first part's `split_group_id` is `null`, and it is non-null again after the second part is restored

#### Scenario: Group shown in the list
- **WHEN** a transaction is split and a client sends `GET /transactions`
- **THEN** every part appears with the same non-null `split_group_id`
