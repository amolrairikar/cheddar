# recurring-api Specification

## Purpose
Lets a client mark a transaction as recurring, have every matching transaction treated as part of it, and see which recurring transactions are expected in a month and whether each one arrived on time, is late, or is still pending.

## Requirements

### Requirement: Recurrence rule
A recurrence rule SHALL have a `frequency` and an `end`, and MAY have an `amount`. `frequency` SHALL be one of `weekly`, `biweekly`, `monthly`, `quarterly`, `semiannual`, `yearly` or `custom`. A `custom` rule SHALL also have exactly one of `interval` or `nth_weekday`. `interval` SHALL be `{"every": N, "unit": U}` with `N` an integer from 1 to 99 and `U` one of `days`, `weeks`, `months` or `years`. `nth_weekday` SHALL be `{"nth": K, "weekday": W}` with `K` one of 1, 2, 3, 4 or -1 (the last) and `W` one of `monday` through `sunday`. A rule with a frequency other than `custom` SHALL NOT have `interval` or `nth_weekday`. `end` SHALL be `{"type": "never"}`, `{"type": "on_date", "date": "YYYY-MM-DD"}` or `{"type": "after_count", "count": N}` with `N` an integer from 2 to 999. `amount`, when present, SHALL be a decimal greater than zero with at most 20 digits, and it is absent or `null` when the rule does not depend on the amount.

#### Scenario: Preset rule
- **WHEN** a rule has `frequency` `monthly` and `end` `{"type": "never"}`
- **THEN** the rule is valid and has no `amount`

#### Scenario: Rule with an amount
- **WHEN** a rule has `frequency` `monthly`, `end` `{"type": "never"}` and `amount` `9.99`
- **THEN** the rule is valid

#### Scenario: Custom interval rule
- **WHEN** a rule has `frequency` `custom`, `interval` `{"every": 3, "unit": "weeks"}` and `end` `{"type": "never"}`
- **THEN** the rule is valid

#### Scenario: Custom nth weekday rule
- **WHEN** a rule has `frequency` `custom`, `nth_weekday` `{"nth": 4, "weekday": "thursday"}` and `end` `{"type": "never"}`
- **THEN** the rule is valid

#### Scenario: Custom rule needs exactly one pattern
- **WHEN** a `custom` rule has neither `interval` nor `nth_weekday`, or has both
- **THEN** the rule is invalid

#### Scenario: Preset rule with a pattern
- **WHEN** a `monthly` rule also has an `interval`
- **THEN** the rule is invalid

#### Scenario: Out-of-range values
- **WHEN** a rule has an `every` of 0 or 100, an `nth` of 5, an unknown weekday, a `count` of 1, an `amount` of 0 or -5, or an `on_date` that is not a real `YYYY-MM-DD` date
- **THEN** the rule is invalid

### Requirement: Recurring transaction membership
A transaction that holds a rule SHALL be the recurring transaction for that rule, and every transaction that belongs to it is a member, the holder included. A transaction SHALL be a member of a rule when it is active, has the same effective merchant as the rule's merchant (compared ignoring case), has the same direction as the rule's direction, and, if the rule has an `amount`, has an effective amount whose absolute value equals it. The rule's merchant and direction SHALL be those of the holder when the rule was set. A transaction's direction is `Income` or `Expense` as given by its `transaction_type`, or, when it has none, by the sign of its amount (negative is an expense). A transaction SHALL be a member of at most one rule. When it matches several, the rule that has an `amount` SHALL win over one that has none, and otherwise the rule whose holder has the lowest id. Setting a rule SHALL make every existing transaction that matches it a member, whatever its date. The holder SHALL always be a member of its own rule. A transaction SHALL become a member when it is created, parsed from an email, restored, or produced by a split, and matches, and SHALL be re-evaluated when its merchant, amount or type is edited: it SHALL join a rule it now matches and SHALL leave one it no longer matches. A client SHALL be able to unlink a member other than the holder, after which it SHALL NOT be made a member of that rule again by any later change, though it may be a member of a different rule it matches. Replacing a rule SHALL re-evaluate membership against the new rule, and unlinked transactions SHALL stay unlinked from it. Clearing a rule SHALL end all membership in it, including unlinks.

#### Scenario: Existing history linked
- **WHEN** Netflix has transactions on 2026-09-05, 2026-10-05 and 2026-11-05, and the one on 2026-11-05 is given a monthly rule
- **THEN** all three are members, and the other two have `recurring_transaction_id` equal to the id of the one on 2026-11-05

#### Scenario: Future transaction linked on arrival
- **WHEN** a transaction with the same merchant and direction as an existing rule is parsed from an email or created by hand
- **THEN** it is a member of that rule

#### Scenario: Merchant ignoring case
- **WHEN** the rule's merchant is `Netflix` and a transaction has the merchant `NETFLIX`
- **THEN** it is a member

#### Scenario: Different direction
- **WHEN** a transaction has the rule's merchant but the other direction
- **THEN** it is not a member

#### Scenario: Amount distinguishes two recurring transactions
- **WHEN** Apple transactions of 9.99 and 6.99 exist, the 9.99 one is given a monthly rule with `amount` `9.99`, and the 6.99 one is given a monthly rule with `amount` `6.99`
- **THEN** each Apple transaction of 9.99 belongs to the first rule only and each of 6.99 to the second only

#### Scenario: No amount means any amount
- **WHEN** a rule has no `amount` and its merchant's bills are 61.20, 58.75 and 70.10
- **THEN** all three are members

#### Scenario: Specific rule wins
- **WHEN** one rule for Apple has `amount` `9.99` and another for Apple has no amount, and a transaction of 9.99 exists
- **THEN** it is a member of the rule with the amount, and a transaction of 4.00 is a member of the other

#### Scenario: Edit makes a transaction match
- **WHEN** a transaction's merchant is edited to the rule's merchant
- **THEN** it becomes a member

#### Scenario: Edit makes a transaction stop matching
- **WHEN** a member's amount is edited so it no longer equals the rule's `amount`
- **THEN** it is no longer a member and its `recurring_transaction_id` is `null`

#### Scenario: Unlinked match stays unlinked
- **WHEN** a member is unlinked and a later email refresh, edit or restore would otherwise match it again
- **THEN** it remains a non-member of that rule

#### Scenario: Holder cannot be unlinked
- **WHEN** a client unlinks the holder from its own rule
- **THEN** the request is rejected

#### Scenario: Clearing the rule
- **WHEN** a rule is cleared
- **THEN** none of its former members has a `recurring_transaction_id` and no unlink is remembered

#### Scenario: Deleted transactions are not members
- **WHEN** a member is soft-deleted
- **THEN** it does not appear as recurring, and it is a member again once restored if it still matches and was not unlinked

### Requirement: Expected dates
A rule's schedule SHALL be anchored on its `anchor_date`, the holder's date when the rule was set, and runs in both directions from it. `weekly` and `biweekly` SHALL repeat every 7 and 14 days. `monthly`, `quarterly`, `semiannual` and `yearly` SHALL repeat every 1, 3, 6 and 12 months on the anchor's day of the month; in a month too short for that day, the occurrence SHALL fall on the month's last day. A custom `interval` SHALL repeat every N days, weeks (7 days), months or years (12 months) with the same day-of-month rule. A custom `nth_weekday` SHALL fall on the Kth (or last) given weekday of every month and does not depend on the anchor's day. No occurrence SHALL fall before the schedule's first date, which is the earliest scheduled date on or after the earlier of the `anchor_date` and 3 days before the earliest member's date. An `on_date` end SHALL exclude occurrences after that date, and an `after_count` end SHALL stop after that many occurrences counted from the first date.

#### Scenario: Weekly
- **WHEN** a weekly rule is anchored on Monday 2026-12-14 and has no earlier member
- **THEN** its expected dates in December 2026 are the 14th, 21st and 28th

#### Scenario: Month end
- **WHEN** a monthly rule is anchored on 2026-01-31 and has no earlier member
- **THEN** its expected date in February 2026 is the 28th and in March 2026 is the 31st

#### Scenario: Every 3 weeks
- **WHEN** a custom rule of every 3 weeks is anchored on 2026-12-07 and has no earlier member
- **THEN** its expected dates are 2026-12-07, 2026-12-28 and 2027-01-18

#### Scenario: Fourth Thursday
- **WHEN** a custom `nth_weekday` rule has `nth` 4 and `weekday` `thursday`
- **THEN** its expected date in December 2026 is the 24th

#### Scenario: Last weekday
- **WHEN** a custom `nth_weekday` rule has `nth` -1 and `weekday` `friday`
- **THEN** its expected date in December 2026 is the 25th

#### Scenario: Schedule extends back over history
- **WHEN** a monthly rule is anchored on 2026-12-14 and a member is dated 2026-09-14
- **THEN** its expected dates include 2026-09-14, 2026-10-14, 2026-11-14 and 2026-12-14 and none earlier

#### Scenario: Nothing before the first member
- **WHEN** a monthly rule is anchored on 2026-12-14 and no member is dated earlier
- **THEN** it has no expected date in November 2026

#### Scenario: End on a date
- **WHEN** a monthly rule starting 2026-01-10 ends on 2026-03-10
- **THEN** its last expected date is 2026-03-10

#### Scenario: End after a count
- **WHEN** a weekly rule whose first date is 2026-12-07 ends after 3 occurrences
- **THEN** its expected dates are 2026-12-07, 2026-12-14 and 2026-12-21 and no others

### Requirement: Recurring occurrences endpoint
The system SHALL provide a `GET /recurring` endpoint with a required `month` query parameter in `YYYY-MM` form. It SHALL respond 200 with a JSON body containing `month`, `today` (the current UTC date), `grace_days` (3), `occurrences` and `summary`. `occurrences` SHALL list one item for each expected date in that month of each active transaction that holds a rule, ordered by `expected_date` and then by the id of the rule's holder. Each item SHALL contain `recurring_transaction_id` (the holder's id), `merchant`, `amount`, `transaction_type`, `account` (the friendly account name if set, otherwise the original), `category`, `expected_date`, `status`, `posted_date`, `matched_transaction_id`, `matched_amount` and `recurrence`. `merchant`, `amount`, `account` and `category` SHALL be those of the holder, and `transaction_type` SHALL be the holder's direction (its type, or the sign of its amount when it has none). `posted_date`, `matched_transaction_id` and `matched_amount` SHALL be `null` when no member satisfied the date. `summary` SHALL contain the counts `on_time`, `late` and `pending`, and `expected_out` and `expected_in`, the sums of the holders' absolute amounts over the month's `Expense` and `Income` occurrences as plain-notation decimal strings. The endpoint SHALL NOT require authentication.

#### Scenario: Occurrences in a month
- **WHEN** an active monthly rule is anchored on 2026-11-15 and a client sends `GET /recurring?month=2026-12`
- **THEN** the system responds 200 with one occurrence whose `expected_date` is `2026-12-15` and which carries the holder's merchant, amount and account

#### Scenario: Past month with history
- **WHEN** a monthly rule has members dated 2026-09-14 and 2026-10-14 and a client sends `GET /recurring?month=2026-10`
- **THEN** the system responds with an occurrence on 2026-10-14 that is `on_time` and matched to that member

#### Scenario: Two recurring transactions from one merchant
- **WHEN** two Apple rules exist, one with `amount` `9.99` and one with `6.99`
- **THEN** the month lists separate occurrences for each, each matched only to its own members

#### Scenario: Ordering
- **WHEN** two rules have occurrences on 2026-12-01 and 2026-12-14
- **THEN** the occurrence on the 1st comes first

#### Scenario: Summary totals
- **WHEN** the month has two expense occurrences of 100 and 50.50, one income occurrence of 3200, one on-time and two pending
- **THEN** `summary` has `expected_out` `150.50`, `expected_in` `3200`, `on_time` 1, `late` 0 and `pending` 3

#### Scenario: No recurring transactions
- **WHEN** no transaction holds a rule and a client sends `GET /recurring?month=2026-12`
- **THEN** the system responds 200 with an empty `occurrences` list and a `summary` of zero counts and totals `0`

#### Scenario: Deleted holder excluded
- **WHEN** the transaction holding a rule is soft-deleted
- **THEN** its occurrences do not appear, and they appear again once it is restored

#### Scenario: Past and future months
- **WHEN** a client asks for a month before or after the current one
- **THEN** the system responds 200 with that month's occurrences, statuses computed against the current date

### Requirement: Occurrence status
Each expected date SHALL be satisfied by at most one member of its rule, and a member SHALL satisfy at most one expected date. A member can satisfy an expected date when its date is from 3 days before to 14 days after it. Where several can, the one nearest the expected date SHALL be chosen, preferring the earlier date on a tie, and expected dates SHALL be settled in date order. A transaction that is not a member of the rule SHALL NOT satisfy any of its dates. Status SHALL be: `on_time` when the satisfying member's date is no later than the expected date plus 3 days; `late` when it is later than that, or when no member satisfied the date and the current UTC date is more than 3 days after the expected date; and `pending` otherwise (no member satisfied the date and the current date is no more than 3 days after it, including dates still to come).

#### Scenario: Posted on the expected date
- **WHEN** a member is dated the expected date
- **THEN** the occurrence is `on_time`, with that member as `matched_transaction_id` and its date as `posted_date`

#### Scenario: Posted within the grace period
- **WHEN** a member is dated 3 days after the expected date
- **THEN** the occurrence is `on_time`

#### Scenario: Posted early
- **WHEN** a member is dated 2 days before the expected date
- **THEN** the occurrence is `on_time`

#### Scenario: Posted after the grace period
- **WHEN** a member is dated 5 days after the expected date
- **THEN** the occurrence is `late` and `posted_date` is that date

#### Scenario: Nothing posted, past the grace period
- **WHEN** no member satisfies the date and the current date is 6 days after the expected date
- **THEN** the occurrence is `late` with `posted_date` and `matched_transaction_id` `null`

#### Scenario: Nothing posted, within the grace period
- **WHEN** no member satisfies the date and the current date is 2 days after the expected date
- **THEN** the occurrence is `pending`

#### Scenario: Expected date in the future
- **WHEN** the expected date is after the current date
- **THEN** the occurrence is `pending`

#### Scenario: One member, one occurrence
- **WHEN** a weekly rule has two expected dates 7 days apart and only one member, dated between them
- **THEN** that member satisfies the nearer date only and the other is unsatisfied

#### Scenario: Unlinked transaction does not count
- **WHEN** a transaction on the expected date has the rule's merchant but was unlinked from it
- **THEN** it does not satisfy the date

#### Scenario: Deleted transactions do not count
- **WHEN** the only member near an expected date is soft-deleted
- **THEN** it does not satisfy the date

### Requirement: Invalid recurring request
`GET /recurring` SHALL respond 422 when `month` is missing, is not a valid `YYYY-MM` month, or is in a year before 1900 or after 2199, and SHALL respond 500 with a JSON `detail` when the database cannot be read.

#### Scenario: Missing month
- **WHEN** a client sends `GET /recurring`
- **THEN** the system responds 422

#### Scenario: Malformed month
- **WHEN** a client sends `GET /recurring?month=2026-13` or `month=December`
- **THEN** the system responds 422

#### Scenario: Month out of range
- **WHEN** a client sends `GET /recurring?month=2200-01`
- **THEN** the system responds 422
