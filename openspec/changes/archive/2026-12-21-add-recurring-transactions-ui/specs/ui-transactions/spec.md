## ADDED Requirements

### Requirement: Recurring section in the detail panel
The transaction detail panel SHALL have a Recurring section between Tags and Notes. For a transaction that is not part of a recurring transaction it SHALL show a switch labelled "Recurring" with the hint "Track bills, subscriptions and paychecks". Turning the switch on SHALL save a monthly rule that never ends and matches any amount, and show the controls below; turning it off SHALL clear the rule, hide them and leave the transaction as it was. The controls SHALL be saved as they are used, like the panel's other controls, and a value that fails validation SHALL not be saved and SHALL show an error beside the control. The controls SHALL be:
- **Repeats**: buttons for Weekly, Every 2 weeks, Monthly, Quarterly, Every 6 months, Yearly and Custom…, one pressed.
- **Custom**, when Custom is pressed: a choice between "Every N units" and "Day of the month". "Every N units" SHALL have a whole number from 1 to 99 and a unit of days, weeks, months or years, defaulting to 3 weeks. "Day of the month" SHALL have an ordinal of 1st, 2nd, 3rd, 4th or last and a weekday, defaulting to 4th Thursday.
- **Ends**: Never, On date or After N. On date shows a date field, and After N a whole number from 2 to 999 defaulting to 12.
- **Amount**: "Any amount" or "Exact amount". Exact amount shows an amount field with a `$`, filled with the transaction's amount as a positive value, and an amount that is not greater than zero SHALL be rejected.
- A summary of the schedule in words, such as "Monthly on the 14th" or "Monthly on the 4th Thursday", with the end appended when there is one, and "Next occurrences" showing the next three dates after the transaction's date, or fewer, or "No more occurrences", when the end limits them.
- A list of past transactions: those with the same merchant and direction as this one, newest first, up to 12 with a count of any more, each with its date, amount and a label of "This transaction", "Recurring" (it is part of this recurring transaction), "Different amount" (an exact amount is set and its amount differs), or "Unlinked" (it matches but was unlinked). It SHALL be headed by how many past transactions are part of the recurring transaction, as "Marks N past transactions as recurring", or "No past transactions match yet". A "Recurring" row, other than this transaction, SHALL have an Unlink button.
For a transaction that is part of a recurring transaction without holding its rule, the section SHALL instead say that it is part of a recurring transaction, with an "Unlink" button and a "View recurring transaction" link that opens the holder; it SHALL NOT show the switch. After it is unlinked the section SHALL show the switch.

#### Scenario: Turn on
- **WHEN** a user turns on Recurring for a transaction with no rule
- **THEN** a monthly rule with no end and any amount is saved, Monthly is pressed, and the summary, next occurrences and past transactions appear

#### Scenario: Turn off
- **WHEN** a user turns Recurring off
- **THEN** the rule is cleared, the controls are hidden, and the repeat icon is gone from every row that was part of it

#### Scenario: Pick a preset
- **WHEN** a user presses Quarterly
- **THEN** the rule is saved as quarterly and the summary reads "Quarterly on the 14th" for a transaction dated the 14th

#### Scenario: Custom every N units
- **WHEN** a user presses Custom, chooses "Every N units", enters 3 and picks weeks
- **THEN** the rule is saved as a custom interval of every 3 weeks and the summary reads "Every 3 weeks on Mondays" for a Monday transaction

#### Scenario: Custom day of the month
- **WHEN** a user presses Custom, chooses "Day of the month", and picks 4th and Thursday
- **THEN** the rule is saved as the 4th Thursday and the summary reads "Monthly on the 4th Thursday"

#### Scenario: Invalid number
- **WHEN** a user enters 0 or 100 as N
- **THEN** nothing is saved and an error is shown

#### Scenario: End on a date
- **WHEN** a user chooses On date and picks a date
- **THEN** it is saved and the summary ends with "until" and that date

#### Scenario: End after a count
- **WHEN** a user chooses After N and enters 3 for a weekly rule
- **THEN** it is saved and "Next occurrences" shows at most two dates

#### Scenario: Exact amount
- **WHEN** a user presses Exact amount
- **THEN** the amount field is filled with the transaction's amount and saved, and past transactions at a different amount are labelled "Different amount"

#### Scenario: Any amount
- **WHEN** a user presses Any amount
- **THEN** the amount is cleared from the rule and past transactions with the merchant and direction are labelled "Recurring"

#### Scenario: Unlink a past transaction
- **WHEN** a user presses Unlink on a "Recurring" row
- **THEN** that transaction is unlinked, its row is labelled "Unlinked" and loses the Unlink button, and the count in the heading drops by one

#### Scenario: A member of another recurring transaction
- **WHEN** a user opens a transaction that is part of a recurring transaction but does not hold the rule
- **THEN** the section says so, offers "Unlink" and "View recurring transaction", and has no switch

### Requirement: Recurring indicator
The transaction table SHALL mark each transaction that is part of a recurring transaction, as reported by its `recurring_transaction_id`, with the repeat icon by its merchant, named "Recurring transaction" for assistive technology, and SHALL NOT mark any other transaction. A transaction that is both split and recurring SHALL show both icons.

#### Scenario: Icon shown
- **WHEN** a transaction holds a rule or was linked to one
- **THEN** its row shows the repeat icon

#### Scenario: No icon
- **WHEN** a transaction is not part of a recurring transaction
- **THEN** its row shows no repeat icon

#### Scenario: Icon removed after unlinking
- **WHEN** a user unlinks a transaction
- **THEN** its row no longer shows the repeat icon
