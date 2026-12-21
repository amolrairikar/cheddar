## ADDED Requirements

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
