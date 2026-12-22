## Purpose

Lets a client list stored transactions and delete them reversibly by id, so mistaken or unwanted transactions can be removed without losing data.

## Requirements

### Requirement: List transactions endpoint
The system SHALL provide a `GET /transactions` endpoint that responds 200 with a JSON body containing a `transactions` list. By default the list SHALL contain only active (not deleted) transactions. When the query parameter `deleted=true` is given, the list SHALL contain only soft-deleted transactions instead. Each item SHALL contain the transaction `id`, `original_merchant`, `original_amount`, `merchant`, `amount`, `original_account_name`, `friendly_account_name`, `transaction_timestamp`, `transaction_date`, `category`, `transaction_type`, `tags`, `notes`, `reviewed`, `manual` and `deleted_at` (empty for an active transaction). `merchant` and `amount` SHALL be the edited values when set and otherwise equal the original values. `transaction_date` SHALL be the edited date when set and otherwise the UTC date (`YYYY-MM-DD`) of `transaction_timestamp`. `friendly_account_name` SHALL be `null` when none is set. `notes` SHALL be `null` when there are none. `reviewed` SHALL be `true` once the transaction has been marked reviewed and `false` otherwise. `manual` SHALL be `true` for a transaction created through `POST /transactions` and `false` for one parsed from an email. Items SHALL be ordered by `id`. The endpoint SHALL NOT require authentication.

#### Scenario: Active transactions listed
- **WHEN** the database holds two active transactions and one deleted transaction and a client sends `GET /transactions`
- **THEN** the system responds 200 and `transactions` holds only the two active ones, each with its `id`

#### Scenario: Deleted transactions listed
- **WHEN** the database holds one deleted transaction and a client sends `GET /transactions?deleted=true`
- **THEN** the system responds 200 and `transactions` holds only that transaction, with a non-empty `deleted_at`

#### Scenario: Tags included
- **WHEN** an active transaction has the tags `vacation` and `shared`
- **THEN** its list item shows both tags

#### Scenario: Unedited values
- **WHEN** a transaction has never been edited
- **THEN** its `merchant` and `amount` equal `original_merchant` and `original_amount`, its `transaction_date` is the UTC date of `transaction_timestamp`, its `notes` is `null` and its `reviewed` is `false`

#### Scenario: Account names
- **WHEN** a transaction parsed for account `Chase 1234` has no friendly account name
- **THEN** its list item has `original_account_name` `Chase 1234` and `friendly_account_name` `null`, and has no `account` key

#### Scenario: Parsed and manual transactions
- **WHEN** one transaction was parsed from an email and another was created with `POST /transactions`
- **THEN** the first has `manual` `false` and the second has `manual` `true`

#### Scenario: Empty database
- **WHEN** no transactions are stored and a client sends `GET /transactions`
- **THEN** the system responds 200 with an empty `transactions` list

### Requirement: Delete transactions endpoint
The system SHALL provide a `DELETE /transactions` endpoint that accepts a JSON body `{"ids": [<integer>, ...]}` and soft-deletes each listed transaction that exists and is active. It SHALL respond 200 with a JSON body containing `deleted`, the ids that were deleted, and `not_found`, the requested ids that were not deleted because no such transaction exists or it was already deleted. A soft-deleted transaction SHALL remain stored and SHALL no longer appear in the default transaction list. An id that appears more than once in the request SHALL be reported once. An empty `ids` list SHALL succeed with both result lists empty. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Transactions deleted
- **WHEN** transactions 1 and 2 are active and a client sends `DELETE /transactions` with `{"ids": [1, 2]}`
- **THEN** the system responds 200 with `deleted` `[1, 2]` and `not_found` `[]`, and neither appears in `GET /transactions`

#### Scenario: Some ids not found
- **WHEN** transaction 1 is active, no transaction 9999 exists, and a client sends `{"ids": [1, 9999]}`
- **THEN** the system responds 200 with `deleted` `[1]` and `not_found` `[9999]`

#### Scenario: Already deleted id
- **WHEN** transaction 1 is already deleted and a client sends `{"ids": [1]}`
- **THEN** the system responds 200 with `deleted` `[]` and `not_found` `[1]`, and the transaction's deletion time is unchanged

#### Scenario: Duplicate ids in request
- **WHEN** a client sends `{"ids": [1, 1]}` and transaction 1 is active
- **THEN** the system responds 200 with `deleted` `[1]` and `not_found` `[]`

#### Scenario: Empty id list
- **WHEN** a client sends `{"ids": []}`
- **THEN** the system responds 200 with `deleted` `[]` and `not_found` `[]`

#### Scenario: Deleted data kept
- **WHEN** a transaction is deleted
- **THEN** it still appears in `GET /transactions?deleted=true` with its original values and tags

#### Scenario: Delete during a refresh
- **WHEN** a refresh is in progress and a client sends `DELETE /transactions`
- **THEN** the system does not respond 409 and processes the delete

### Requirement: Transaction endpoint errors
The system SHALL respond 422 to `DELETE /transactions` when the body is missing, is not valid JSON, lacks `ids`, or holds an `ids` value that is not a list of integers, and SHALL NOT change any transaction. The system SHALL respond 500 with a `detail` message when the database cannot be read or written by either transaction endpoint, and a failed delete SHALL NOT change any transaction.

#### Scenario: Invalid body
- **WHEN** a client sends `DELETE /transactions` with `{"ids": ["a"]}`
- **THEN** the system responds 422 and no transaction is changed

#### Scenario: Missing ids
- **WHEN** a client sends `DELETE /transactions` with `{}`
- **THEN** the system responds 422

#### Scenario: Database failure on list
- **WHEN** the database cannot be opened and a client sends `GET /transactions`
- **THEN** the system responds 500 with a `detail` message

#### Scenario: Database failure on delete
- **WHEN** the database fails while deleting
- **THEN** the system responds 500 with a `detail` message and no transaction is marked deleted

### Requirement: Update transaction endpoint
The system SHALL provide a `PATCH /transactions/{id}` endpoint that accepts a JSON object with any of `merchant`, `amount`, `category`, `transaction_type`, `tags`, `notes`, `transaction_date` and `reviewed`, changes only the fields present, and responds 200 with the updated transaction in the same form as a list item. `merchant` SHALL be a string, which may be empty. `amount` SHALL be a finite decimal of at most 20 digits, which may be zero, and SHALL be returned as a decimal string in plain notation. `category` SHALL be the name of an existing category, matched ignoring case, and SHALL be stored and returned with the category's own spelling. `transaction_type` SHALL be `Income` or `Expense`. `tags` SHALL be a list of non-blank strings that replaces all of the transaction's tags. `notes` SHALL be a string of at most 2000 characters. `transaction_date` SHALL be a valid `YYYY-MM-DD` date. `reviewed` SHALL be `true` to mark the transaction reviewed or `false` to return it to needing review. Surrounding whitespace SHALL be removed from `category`, tags and `notes`, and a repeated tag SHALL be stored once. A `null` value SHALL revert `merchant`, `amount` or `transaction_date` to the original and SHALL clear `category`, `transaction_type` or `notes`; a `notes` value that is empty after trimming SHALL also clear the notes. An empty object SHALL change nothing. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Fields updated
- **WHEN** a client sends `PATCH /transactions/1` with `{"category": "Travel", "transaction_type": "Expense", "tags": ["work"]}`
- **THEN** the system responds 200 with those values, and all other fields are unchanged

#### Scenario: Merchant and amount edited
- **WHEN** a client sends `{"merchant": "Uber", "amount": "-15.00"}` for a transaction whose original merchant is `UBER *TRIP`
- **THEN** `merchant` is `Uber` and `amount` is `-15.00`, while `original_merchant` and `original_amount` are unchanged

#### Scenario: Null reverts or clears
- **WHEN** an edited and categorized transaction is patched with `{"merchant": null, "category": null}`
- **THEN** `merchant` equals `original_merchant` and `category` is `null`

#### Scenario: Category spelling follows the list
- **WHEN** category `Travel` exists and a client sends `{"category": "  travel "}`
- **THEN** the transaction's `category` is `Travel`

#### Scenario: Tags replaced
- **WHEN** a transaction tagged `a` and `b` is patched with `{"tags": [" c ", "c"]}`
- **THEN** its only tag is `c`

#### Scenario: Tags cleared
- **WHEN** a client sends `{"tags": []}`
- **THEN** the transaction has no tags

#### Scenario: Marked reviewed
- **WHEN** a client sends `{"reviewed": true}` for an unreviewed transaction
- **THEN** the system responds 200 with `reviewed` `true`, and sending `{"reviewed": false}` afterwards returns it to `false`

#### Scenario: Notes set and cleared
- **WHEN** a client sends `{"notes": "  Birthday dinner  "}` and later `{"notes": null}`
- **THEN** `notes` is first `Birthday dinner` and then `null`

#### Scenario: Blank notes cleared
- **WHEN** a client sends `{"notes": "   "}` for a transaction that has notes
- **THEN** `notes` is `null`

#### Scenario: Date edited and reverted
- **WHEN** a transaction timestamped `2026-12-01T23:30:00+00:00` is patched with `{"transaction_date": "2026-11-30"}` and later with `{"transaction_date": null}`
- **THEN** `transaction_date` is first `2026-11-30` and then `2026-12-01`, and `transaction_timestamp` is unchanged throughout

#### Scenario: Empty object
- **WHEN** a client sends `{}` for an active transaction
- **THEN** the system responds 200 with the transaction unchanged

#### Scenario: Update during a refresh
- **WHEN** a refresh is in progress and a client sends a valid update
- **THEN** the system does not respond 409 and processes the update

### Requirement: Protected fields and update errors
The system SHALL respond 422 to an update, without changing anything, when the body is missing or is not a JSON object, when it contains any field other than those the update endpoint accepts (including `id`, `original_merchant`, `original_amount`, `transaction_timestamp`, `original_account_name`, `friendly_account_name`, `manual` and `deleted_at`), when a value is invalid (including `null` for `tags` or `reviewed`, a `notes` value over 2000 characters, a `transaction_date` that is not a valid `YYYY-MM-DD` date, and a `category` that is blank or is not an existing category), or when the path id is not a positive integer that the database can hold. It SHALL respond 404 with `detail` `transaction not found` when no active transaction has the id, including when the transaction is deleted. It SHALL respond 500 with a `detail` message when the database fails, leaving the transaction unchanged.

#### Scenario: Protected field rejected
- **WHEN** a client sends `{"category": "Travel", "original_account_name": "Other"}`
- **THEN** the system responds 422 and neither field is changed

#### Scenario: Friendly account name rejected
- **WHEN** a client sends `{"friendly_account_name": "Roth IRA"}`
- **THEN** the system responds 422 and nothing is changed

#### Scenario: Invalid value
- **WHEN** a client sends `{"transaction_type": "Transfer"}`, `{"amount": "abc"}`, `{"category": "  "}`, `{"tags": null}`, `{"reviewed": null}` or `{"transaction_date": "2026-02-30"}`
- **THEN** the system responds 422 and nothing is changed

#### Scenario: Unknown category
- **WHEN** no category `Hobbies` exists and a client sends `{"category": "Hobbies"}`
- **THEN** the system responds 422 and nothing is changed

#### Scenario: Oversized amount
- **WHEN** a client sends `{"amount": "1e999999999"}`
- **THEN** the system responds 422 and nothing is changed

#### Scenario: Unknown id
- **WHEN** a client updates id 9999 and no such transaction exists
- **THEN** the system responds 404

#### Scenario: Deleted transaction
- **WHEN** a client updates a soft-deleted transaction
- **THEN** the system responds 404 and the transaction is unchanged

#### Scenario: Database failure on update
- **WHEN** the database fails during an update
- **THEN** the system responds 500 with a `detail` message and nothing is changed

### Requirement: List transaction filters
`GET /transactions` SHALL accept the optional query parameters `start_date`, `end_date`, `merchant`, `category`, `original_account_name`, `tag` and `transaction_type`, and SHALL list only transactions that satisfy every parameter given, including the `deleted` selection. `start_date` and `end_date` are `YYYY-MM-DD` dates that bound, inclusively, the transaction's `transaction_date` (the edited date when set, otherwise the UTC date of the timestamp), and either MAY be given alone. The other parameters MAY be repeated, and a transaction satisfies a repeated parameter when it matches any of its values. `merchant` SHALL match when the transaction's current merchant (edited, otherwise original) contains the value. `category`, `original_account_name` and `tag` SHALL match the whole value, and `tag` matches when any of the transaction's tags does. All text matching SHALL ignore case, including for non-ASCII letters, and SHALL treat every character literally. `transaction_type` SHALL be `Income` or `Expense`. A matching transaction SHALL be listed once, in `id` order, with all its tags.

#### Scenario: Date range is inclusive
- **WHEN** a client sends `start_date=2026-10-01&end_date=2026-10-31`
- **THEN** transactions dated from 1 October to 31 October are listed and others are not

#### Scenario: Edited date used
- **WHEN** a transaction timestamped `2026-11-01T02:00:00+00:00` has the edited date `2026-10-31` and a client sends `end_date=2026-10-31`
- **THEN** it is listed, and `start_date=2026-11-01` does not list it

#### Scenario: Merchant substring
- **WHEN** a client sends `merchant=uber` and a transaction's merchant is `UBER *TRIP`
- **THEN** it is listed

#### Scenario: Edited merchant searched
- **WHEN** a merchant was edited from `SQ *JOES` to `Joe's Diner`
- **THEN** `merchant=diner` lists the transaction and `merchant=SQ *` does not

#### Scenario: Any of several tags
- **WHEN** a client sends `tag=work&tag=shared`
- **THEN** transactions with either tag are listed once each, showing all their tags

#### Scenario: Different filters combined
- **WHEN** a client sends `category=travel&transaction_type=Expense`
- **THEN** only transactions matching both are listed

#### Scenario: Wildcard characters are literal
- **WHEN** a client sends `merchant=%`
- **THEN** only transactions whose merchant contains `%` are listed

#### Scenario: Filters with deleted
- **WHEN** a client sends `deleted=true&original_account_name=Venmo`
- **THEN** only soft-deleted transactions whose original account name is `Venmo` are listed

#### Scenario: Nothing matches
- **WHEN** no transaction matches the filters
- **THEN** the system responds 200 with an empty `transactions` list

### Requirement: Invalid list filters
The system SHALL respond 422 to `GET /transactions` when a date is not a valid `YYYY-MM-DD` date, when a text filter value is empty or only whitespace, or when `transaction_type` is not `Income` or `Expense`. When `start_date` is after `end_date`, it SHALL respond 422 with `detail` `start_date must not be after end_date`.

#### Scenario: Invalid value
- **WHEN** a client sends `start_date=yesterday`, `transaction_type=Transfer` or `merchant=`
- **THEN** the system responds 422

#### Scenario: Reversed range
- **WHEN** a client sends `start_date=2026-11-02&end_date=2026-11-01`
- **THEN** the system responds 422 with `detail` `start_date must not be after end_date`

### Requirement: Create transaction endpoint
The system SHALL provide a `POST /transactions` endpoint that creates a transaction by hand and responds 201 with it in the same form as a list item. The body SHALL be a JSON object with the required fields `merchant`, `amount`, `transaction_type`, `transaction_date` and `account`, and the optional fields `category`, `tags` and `notes`. `merchant` and `account` SHALL be strings that are non-blank after surrounding whitespace is removed. `amount` SHALL be a finite decimal of at most 20 digits. `transaction_type` SHALL be `Income` or `Expense`. `transaction_date` SHALL be a valid `YYYY-MM-DD` date. `category`, `tags` and `notes` SHALL follow the rules of the update endpoint, and a missing `category` or `notes` SHALL leave it empty. The new transaction SHALL have `manual` `true`, `reviewed` `false` and no deletion time, SHALL use the given merchant, amount and account as its original merchant, original amount and original account name, SHALL have no friendly account name, and SHALL have a `transaction_timestamp` of midnight UTC on `transaction_date`. A transaction created this way SHALL NOT be changed or removed by a refresh. The system SHALL respond 422, creating nothing, when the body is missing or is not a JSON object, lacks a required field, contains any other field, or holds an invalid value, including a `category` that is not an existing category. It SHALL respond 500 with a `detail` message when the database fails, creating nothing. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Transaction created
- **WHEN** a client sends `POST /transactions` with `{"merchant": "Corner Bakery", "amount": "12.50", "transaction_type": "Expense", "transaction_date": "2026-12-19", "account": "Chase Sapphire", "category": "Dining", "tags": ["lunch"], "notes": "With Sam"}`
- **THEN** the system responds 201 with a new `id`, those values, `manual` `true`, `reviewed` `false`, `transaction_timestamp` `2026-12-19T00:00:00+00:00`, `original_merchant` `Corner Bakery`, `original_amount` `12.50` and `original_account_name` `Chase Sapphire`, and it appears in `GET /transactions`

#### Scenario: Optional fields omitted
- **WHEN** a client sends only the required fields
- **THEN** the system responds 201 with `category` `null`, no tags and `notes` `null`

#### Scenario: Created transaction survives a refresh
- **WHEN** a transaction was created by hand and a refresh then stores new transactions
- **THEN** the created transaction is unchanged and still listed

#### Scenario: Missing required field
- **WHEN** a client sends a body without `account`
- **THEN** the system responds 422 and nothing is created

#### Scenario: Invalid value
- **WHEN** a client sends a blank `merchant`, an `amount` of `abc`, a `transaction_type` of `Transfer`, a `transaction_date` of `19/12/2026`, an unknown `category`, or an extra field such as `reviewed`
- **THEN** the system responds 422 and nothing is created

#### Scenario: Database failure on create
- **WHEN** the database fails while creating a transaction
- **THEN** the system responds 500 with a `detail` message and nothing is created

### Requirement: Restore transactions endpoint
The system SHALL provide a `POST /transactions/restore` endpoint that accepts a JSON body `{"ids": [<integer>, ...]}` and makes each listed soft-deleted transaction active again. It SHALL respond 200 with a JSON body containing `restored`, the ids that were restored, and `not_found`, the requested ids that were not restored because no such transaction exists or it is not deleted. A restored transaction SHALL have no deletion time and SHALL keep all its other values and tags, and SHALL appear in the default transaction list again. An id that appears more than once in the request SHALL be reported once. An empty `ids` list SHALL succeed with both result lists empty. The system SHALL respond 422 when the body is missing, is not valid JSON, lacks `ids`, or holds an `ids` value that is not a list of integers, and SHALL respond 500 with a `detail` message when the database fails, restoring nothing. The endpoint SHALL NOT require authentication, and SHALL NOT wait for or be blocked by a refresh in progress.

#### Scenario: Transactions restored
- **WHEN** transactions 1 and 2 are deleted and a client sends `POST /transactions/restore` with `{"ids": [1, 2]}`
- **THEN** the system responds 200 with `restored` `[1, 2]` and `not_found` `[]`, and both appear in `GET /transactions` with their original values, edits and tags

#### Scenario: Active or unknown id
- **WHEN** transaction 1 is active, no transaction 9999 exists, and a client sends `{"ids": [1, 9999]}`
- **THEN** the system responds 200 with `restored` `[]` and `not_found` `[1, 9999]`

#### Scenario: Duplicate ids in request
- **WHEN** a client sends `{"ids": [1, 1]}` and transaction 1 is deleted
- **THEN** the system responds 200 with `restored` `[1]` and `not_found` `[]`

#### Scenario: Empty id list
- **WHEN** a client sends `{"ids": []}`
- **THEN** the system responds 200 with `restored` `[]` and `not_found` `[]`

#### Scenario: Invalid body
- **WHEN** a client sends `{"ids": ["a"]}` or `{}`
- **THEN** the system responds 422 and no transaction is changed

#### Scenario: Database failure on restore
- **WHEN** the database fails while restoring
- **THEN** the system responds 500 with a `detail` message and no transaction is restored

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

### Requirement: Recurrence on transaction items
Each transaction item returned by the API SHALL contain `recurrence` and `recurring_transaction_id`. `recurrence` SHALL be the transaction's recurrence rule as defined by the `recurring-api` capability, together with its `anchor_date` (the `YYYY-MM-DD` date the transaction had when the rule was set), when the transaction holds a rule, and `null` otherwise. `recurring_transaction_id` SHALL be the id of the recurring transaction the transaction is a member of, which is its own id for the holder, and `null` when it is a member of none. `PATCH /transactions/{id}` SHALL accept a `recurrence` field holding a rule, which sets the rule (replacing any existing one, with the transaction's current date as `anchor_date`), or `null`, which removes it. It SHALL also accept `recurring_transaction_id` with the value `null` only, which unlinks the transaction from the recurring transaction it belongs to. When a field is omitted the corresponding state SHALL be unchanged. An invalid rule, an `anchor_date` in a request, a `recurring_transaction_id` other than `null`, or unlinking a transaction that is not a member of any recurring transaction or is the holder of its rule SHALL be rejected with 422 and change nothing. Which transactions are members SHALL follow the `recurring-api` capability, so a response to a create, edit, restore or split already shows the resulting membership.

#### Scenario: Set a preset rule
- **WHEN** transaction 1 is dated 2026-12-14 and a client sends `PATCH /transactions/1` with `{"recurrence": {"frequency": "monthly", "end": {"type": "never"}}}`
- **THEN** the system responds 200 and the item's `recurrence` has `frequency` `monthly`, `anchor_date` `2026-12-14`, `end` `{"type": "never"}` and no `amount`, and its `recurring_transaction_id` is 1

#### Scenario: Set a rule with an amount
- **WHEN** a client patches `recurrence` with a monthly rule and `amount` `9.99`
- **THEN** the item's `recurrence` has `amount` `9.99`

#### Scenario: Set a custom rule
- **WHEN** a client patches `recurrence` with `frequency` `custom` and `nth_weekday` `{"nth": 4, "weekday": "thursday"}`
- **THEN** the system responds 200 and the item's `recurrence` contains that `nth_weekday`

#### Scenario: History becomes recurring
- **WHEN** transactions 1, 2 and 3 have the same merchant and direction, and a client sets a rule on 3
- **THEN** `GET /transactions` shows `recurring_transaction_id` 3 on items 1, 2 and 3 and `recurrence` only on item 3

#### Scenario: Replace a rule
- **WHEN** a transaction recurs monthly and a client patches `recurrence` with a weekly rule
- **THEN** the item's `recurrence` is the weekly rule and nothing remains of the monthly one

#### Scenario: Clear a rule
- **WHEN** a transaction has a rule and a client patches `{"recurrence": null}`
- **THEN** the system responds 200, the item's `recurrence` and `recurring_transaction_id` are `null`, its former members' `recurring_transaction_id` are `null`, and `GET /recurring` no longer lists it

#### Scenario: Unlink a member
- **WHEN** transaction 1 is a member of the rule held by transaction 3 and a client patches transaction 1 with `{"recurring_transaction_id": null}`
- **THEN** the system responds 200 with `recurring_transaction_id` `null`, and it stays `null` after later edits

#### Scenario: Cannot unlink the holder
- **WHEN** a client patches the holder of a rule with `{"recurring_transaction_id": null}`
- **THEN** the system responds 422 and the rule is unchanged

#### Scenario: Cannot link by id
- **WHEN** a client patches `{"recurring_transaction_id": 3}`
- **THEN** the system responds 422

#### Scenario: New matching transaction
- **WHEN** a rule exists and a client creates a transaction with `POST /transactions` that matches it
- **THEN** the response's `recurring_transaction_id` is the holder's id and `recurrence` is `null`

#### Scenario: Other edits keep the rule
- **WHEN** a transaction has a rule and a client patches only `notes`
- **THEN** the item's `recurrence` is unchanged

#### Scenario: Invalid rule
- **WHEN** a client patches `recurrence` with `{"frequency": "fortnightly", "end": {"type": "never"}}`
- **THEN** the system responds 422 and the transaction is unchanged

#### Scenario: Anchor date cannot be sent
- **WHEN** a client patches `recurrence` including an `anchor_date`
- **THEN** the system responds 422

#### Scenario: No rule by default
- **WHEN** a transaction has never been given a rule and matches none
- **THEN** its list item has `recurrence` `null` and `recurring_transaction_id` `null`

#### Scenario: Split keeps the rule
- **WHEN** a transaction holding a rule is split
- **THEN** the transaction the split updates keeps its rule, and each part is a member of a rule only if it matches one

#### Scenario: Unknown or deleted transaction
- **WHEN** a client patches `recurrence` or `recurring_transaction_id` on a transaction that does not exist or is deleted
- **THEN** the system responds 404

### Requirement: Client edits pin fields
A successful `PATCH /transactions/{id}` that changes `merchant`, `category`, `transaction_type`, `notes`, `tags` or `reviewed` SHALL mark each changed field as set by hand for that transaction, and SHALL clear any record that a rule set it. The mark does not protect the field: the next time rules are applied, a rule that sets the field overwrites it and removes the mark. Setting a field to its current value SHALL NOT pin it. Reverting `merchant` with `null` SHALL pin it as well, because that is also the user's choice; clearing `category`, `transaction_type` or `notes` with `null` SHALL pin them too. `amount` and `transaction_date` SHALL NOT be rule-settable and are never pinned. Changes made by rules SHALL NOT pin anything.

#### Scenario: Edit pins the field
- **WHEN** a client patches a transaction with `{"category": "Groceries"}`
- **THEN** its item lists `category` in `pinned_fields`

#### Scenario: Unchanged value does not pin
- **WHEN** a client patches a transaction with the category it already has
- **THEN** `pinned_fields` does not include `category`

#### Scenario: Other fields not pinned
- **WHEN** a client patches only `amount`
- **THEN** `pinned_fields` does not change

#### Scenario: Rules do not pin
- **WHEN** a rule sets a category on a transaction
- **THEN** `category` is not in its `pinned_fields`

#### Scenario: A rule takes over an edited field
- **WHEN** a client sets a category and a matching rule that sets a category is then applied
- **THEN** `category` is no longer in `pinned_fields`

### Requirement: Values entered when creating a transaction are recorded as set by hand
A transaction created through `POST /transactions` SHALL have `category`, `notes` and `tags` marked as set by hand when the client gave them (a category, non-blank notes, at least one tag), because they are the user's own choice. Its type, merchant, amount, date and account SHALL NOT be marked. Matching rules are applied to the new transaction and overwrite what they set.

#### Scenario: Category given at creation is overwritten by a rule
- **WHEN** a client creates a transaction with category `Auto` and a rule matching it sets `Gas`
- **THEN** its category is `Gas` and `pinned_fields` is `[]`

#### Scenario: Category given at creation, no rule
- **WHEN** a client creates a transaction with category `Auto` and no rule sets a category
- **THEN** its category is `Auto` and `pinned_fields` is `["category"]`

#### Scenario: Nothing given, nothing pinned
- **WHEN** a client creates a transaction with only the required fields
- **THEN** its `pinned_fields` is `[]` and matching rules set its category

### Requirement: Pinned fields and applied rules on transaction items
Every transaction item returned by the transaction endpoints SHALL include `pinned_fields`, the list of fields the user changed by hand and that no rule has set since (a subset of `merchant`, `category`, `transaction_type`, `notes`, `tags`, `reviewed`, in that order), and `applied_rules`, a list of `{"id", "name", "fields"}` for each rule that set a field on the transaction, where `fields` names the fields it set, ordered by rule position. Both SHALL be empty lists when there are none. A split that a rule made SHALL show the rule in `applied_rules` with the field `split`. Responses to creating and restoring a transaction SHALL already include the result of applying the rules.

#### Scenario: Never edited
- **WHEN** a transaction was never edited and no rule matches it
- **THEN** its item has `pinned_fields` `[]` and `applied_rules` `[]`

#### Scenario: Set by a rule
- **WHEN** rule 3, named `Gas stations`, set the category of a transaction
- **THEN** its `applied_rules` is `[{"id": 3, "name": "Gas stations", "fields": ["category"]}]`

#### Scenario: Restored transaction
- **WHEN** a deleted transaction is restored and a rule matches it
- **THEN** the restore result already shows the rule's changes
