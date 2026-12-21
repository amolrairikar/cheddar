## ADDED Requirements

### Requirement: Split a transaction
The transaction detail panel SHALL offer a "Split transaction" button for a transaction, above the buttons to mark it reviewed and delete it, that replaces the panel's contents with a split view. The split view SHALL show the transaction's merchant, amount, date and account, an allocation summary, a "Split evenly" button, an "Add part" button and a card for each part. It SHALL start with two parts that share the transaction's amount evenly, each with the transaction's merchant, date, type and category, and with its tags and notes on the first part only. Each part card SHALL offer an editable merchant, amount (as a positive value), date, an Expense or Income choice, a category picker and a tag editor like those of the detail panel, and notes; the first part SHALL be labelled as updating the existing transaction and the others as new transactions. The allocation summary SHALL show how much of the transaction's amount is assigned, a progress bar, and whether the amount is fully assigned, has an amount left, or is over, treating expense amounts as negative and income amounts as positive. "Split evenly" SHALL share the amount equally among the parts, giving any leftover cent to the first part. "Add part" SHALL add a part with the unassigned amount, up to 20 parts. Every part except the first SHALL have a Remove control while there are more than two parts. While amounts are left unassigned, each part SHALL offer to assign the remaining amount to it. The submit button, labelled with the number of parts, SHALL be enabled only when the parts add up to the transaction's amount exactly, every merchant is non-blank, every amount is greater than zero and every date is valid; an invalid field SHALL show an error beside it. Cancelling, closing the split view or pressing Escape outside a picker SHALL return to the detail panel without saving. Submitting SHALL split the transaction through the API, then show the transaction as first part and add the other parts to the table, and show a notice saying how many transactions it was split into with an Undo control. A failed split SHALL show an error notice and change nothing.

#### Scenario: Split view opens
- **WHEN** a user activates "Split transaction" on an expense of `$184.32`
- **THEN** the split view shows two parts of `92.16` each, with the summary showing the amount fully assigned

#### Scenario: Amounts must add up
- **WHEN** a user changes the first part to `100.00` and leaves the second at `92.16`
- **THEN** the summary shows `$8.16` over and the submit button is disabled, and changing the second part to `84.32` enables it

#### Scenario: Assign the remainder
- **WHEN** a user lowers the first part so `$20.00` is unassigned and activates the control to assign the remaining amount to the second part
- **THEN** the second part's amount grows by `20.00` and the amount is fully assigned

#### Scenario: Add and remove parts
- **WHEN** a user activates "Add part" and then removes the new part
- **THEN** the split view shows three parts and then two again, and the first part has no Remove control

#### Scenario: Even split with a leftover cent
- **WHEN** a user splits `$10.00` into three parts with "Split evenly"
- **THEN** the amounts are `3.34`, `3.33` and `3.33`

#### Scenario: Each part has its own attributes
- **WHEN** a user gives the second part the category `Alcohol & Bars`, the tag `party` and a different merchant
- **THEN** after submitting, the table shows the first part with its category and the new transaction with `Alcohol & Bars`, the tag `party` and the new merchant

#### Scenario: Split succeeds
- **WHEN** a user submits a balanced split into three parts
- **THEN** the table shows three transactions that add up to the original amount, and a notice says the transaction was split into 3 transactions with an Undo control

#### Scenario: Undo a split
- **WHEN** a user activates Undo in the split notice
- **THEN** the new transactions are removed from the table and the first part returns to its values from before the split

#### Scenario: Cancel
- **WHEN** a user edits parts and then activates Cancel
- **THEN** the detail panel returns and nothing is saved

#### Scenario: Split fails
- **WHEN** the API rejects the split
- **THEN** an error notice is shown and the table is unchanged

### Requirement: Split indicator
The transaction table SHALL mark each transaction that is part of a split, as reported by its `split_group_id`, with the split icon by its merchant, named "Split transaction" for assistive technology, and SHALL NOT mark any other transaction.

#### Scenario: Icon shown
- **WHEN** a transaction has been split into two
- **THEN** both rows show the split icon

#### Scenario: No icon
- **WHEN** a transaction was never split
- **THEN** its row shows no split icon
