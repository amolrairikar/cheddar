## MODIFIED Requirements

### Requirement: Transaction table
The table SHALL list the transactions that match the tab, search and filters, sorted by date (newest first) by default, and SHALL let the user sort by merchant or amount by activating its column header, toggling the direction when the same header is activated again. When sorted by date, rows SHALL be grouped under day headings that show the day and the net amount of the group's rows on that page. Each row SHALL show a selection checkbox, a review-status control, the merchant (with the original merchant beneath it when the merchant has been edited, and a note indicator when the transaction has notes), a category pill showing the category name and its color from the category list (or an Uncategorized marker), the account name, up to two tags with a count of any more, and the amount. A refund is an expense whose amount is positive, such as a reimbursement. An amount SHALL be shown as a currency value, with a plus sign and green color for income and for a refund, and a minus sign and red color for any other expense. Sorting by amount and the day headings' net amounts SHALL use these signs. A transaction's direction SHALL be its transaction type when it has one and otherwise the sign of its amount (negative is an expense). The account name SHALL be the friendly name when set, otherwise the original name. Activating a row SHALL open it in the detail panel.

#### Scenario: Default order and grouping
- **WHEN** the page opens with transactions on several days
- **THEN** rows are grouped by day, newest day first, and each day heading shows the day and its net amount

#### Scenario: Sort by amount
- **WHEN** a user activates the Amount header twice
- **THEN** rows are first ordered by one amount direction and then the other, without day groups

#### Scenario: Amount direction from sign
- **WHEN** a transaction has amount `-18.23` and no transaction type
- **THEN** it is shown as `−$18.23` in red

#### Scenario: Type overrides sign
- **WHEN** a transaction has amount `-18.23` and transaction type Income
- **THEN** it is shown as `+$18.23` in green

#### Scenario: Edited merchant
- **WHEN** a transaction's merchant was edited from `UBER * EATS PENDING` to `Uber Eats`
- **THEN** its row shows `Uber Eats` with `UBER * EATS PENDING` beneath it

#### Scenario: Category color
- **WHEN** a transaction's category has a color in the category list
- **THEN** its pill shows that color

#### Scenario: Open a row
- **WHEN** a user activates a row
- **THEN** the detail panel opens for that transaction and the row is marked as active

#### Scenario: Refund
- **WHEN** a transaction has amount `50.00` and transaction type Expense
- **THEN** it is shown as `+$50.00` in green, and it adds $50 to its day's net amount

### Requirement: Transaction detail panel
Activating a row SHALL open a detail panel beside the table on wide screens and as an overlay sheet on narrow screens, which can be closed with its close control or Escape. The panel SHALL show the transaction's merchant, amount and review status in its heading and offer editable merchant, amount (as a positive value), date and an Expense or Income choice; a category picker listing, as colored pills, the categories of the group that matches the transaction's direction (Income categories for an income transaction, Expenses categories for an expense) and also its current category if that is in the other group, the current one selected, with a "+ New" choice; a tag editor showing the tags as removable chips with a field where Enter or a comma adds a tag and Backspace in the empty field removes the last one, and suggestions of tags already used elsewhere; a notes field; a Source section; and buttons to mark the transaction reviewed (or reopen it) and to delete it. Text fields (merchant, amount, date and notes) SHALL be saved when they lose focus or Enter is pressed in them, and the other controls SHALL be saved when used. Saving an amount SHALL store it positive when the transaction is income or a refund (an expense whose amount is positive) and negative for any other expense. An invalid amount or date SHALL not be saved and SHALL show an error beside the field. Choosing a category SHALL select it, and choosing the selected category again SHALL clear it. "+ New" SHALL let the user type a category name, create it through the category API and assign it; a name that already exists (ignoring case) SHALL assign the existing category instead. A new category SHALL be created in the Income group when the transaction's direction is income (its type is Income, or its type is unset and its amount is positive) and in the Expenses group when it is an expense, using the direction the panel shows when "+ New" is used. The Source section SHALL show the account name, the original merchant (or "Added manually") and the original amount, and a "Restore original" control, shown only when the merchant, amount or date differs from the original, SHALL set them back to the original values. Marking a transaction reviewed from the panel SHALL close the panel.

#### Scenario: Edit merchant
- **WHEN** a user changes the merchant and moves focus out of the field
- **THEN** the change is saved, the row shows the new merchant with the original beneath it, and the original merchant shown in Source is unchanged

#### Scenario: Invalid amount
- **WHEN** a user clears the amount field and moves focus away
- **THEN** nothing is saved, an error is shown beside the field and the previous amount is kept

#### Scenario: Amount sign follows direction
- **WHEN** a user edits the amount of an expense to `20.00`
- **THEN** the saved amount is `-20.00` and the row shows `−$20.00`

#### Scenario: Picker offers the matching group
- **WHEN** a user opens an expense transaction that has no category
- **THEN** the picker lists the Expenses categories and does not list `Paycheck`, `Bonus` or `Stock Plan`, and for an income transaction it lists those three and no Expenses category

#### Scenario: Picker follows the type
- **WHEN** a user switches a transaction in the panel from Expense to Income
- **THEN** the picker lists the Income categories

#### Scenario: Current category from the other group stays
- **WHEN** an expense transaction has the category `Paycheck` and a user opens it
- **THEN** the picker lists `Paycheck` selected as well as the Expenses categories, and choosing it again clears it

#### Scenario: Picker while adding a transaction
- **WHEN** a user adding a transaction switches the type from Expense to Income
- **THEN** the picker lists the Income categories

#### Scenario: Choose and clear category
- **WHEN** a user chooses Dining and then chooses Dining again
- **THEN** the transaction is saved with category Dining and then with no category

#### Scenario: New category
- **WHEN** a user chooses "+ New", types `Pets` and presses Enter
- **THEN** the category `Pets` is created, assigned to the transaction and offered in every category list on the page

#### Scenario: New category for an income transaction
- **WHEN** a user opens an income transaction, chooses "+ New", types `Interest` and presses Enter
- **THEN** `POST /categories` is sent with the group `Income`, and the category `Interest` is assigned to the transaction

#### Scenario: New category for an expense transaction
- **WHEN** a user opens an expense transaction, chooses "+ New", types `Pets` and presses Enter
- **THEN** `POST /categories` is sent with the group `Expenses`

#### Scenario: New category after changing the type
- **WHEN** a user switches a transaction in the panel from Expense to Income and then creates `Interest` with "+ New"
- **THEN** the category is created in the Income group

#### Scenario: New category while adding a transaction
- **WHEN** a user adding a transaction chooses the type Income, then "+ New" and creates `Interest`
- **THEN** the category is created in the Income group

#### Scenario: Existing category typed
- **WHEN** a user chooses "+ New" and types `dining`
- **THEN** no category is created and the transaction is assigned `Dining`

#### Scenario: Tags
- **WHEN** a user types `lunch` and presses Enter, then presses Backspace in the empty field
- **THEN** the tag `lunch` is added and saved, then removed and saved

#### Scenario: Notes
- **WHEN** a user types a note and moves focus out of the notes field
- **THEN** the note is saved and the row shows a note indicator

#### Scenario: Restore original
- **WHEN** a user activates "Restore original" on a transaction whose merchant and amount were edited
- **THEN** the merchant and amount return to the original values and the control disappears

#### Scenario: Mark reviewed closes the panel
- **WHEN** a user has the panel open on an unreviewed transaction and activates "Mark reviewed"
- **THEN** the transaction is saved as reviewed and the panel closes

#### Scenario: Panel on a narrow screen
- **WHEN** the page is narrow and a user opens a row
- **THEN** the panel appears as an overlay that can be dismissed

#### Scenario: Reimbursement marked as an expense
- **WHEN** a user switches a `+$50.00` income transaction to Expense
- **THEN** it still shows `+$50.00`, and its picker lists the Expenses categories

#### Scenario: Edit a refund's amount
- **WHEN** a user changes the amount of a refund from `50.00` to `45.00`
- **THEN** `45.00` is saved and the transaction shows `+$45.00`

### Requirement: Split a transaction
The transaction detail panel SHALL offer a "Split transaction" button for a transaction, above the buttons to mark it reviewed and delete it, that replaces the panel's contents with a split view. The split view SHALL show the transaction's merchant, amount, date and account, an allocation summary, a "Split evenly" button, an "Add part" button and a card for each part. It SHALL start with two parts that share the transaction's amount evenly, each with the transaction's merchant, date, type and category, and with its tags and notes on the first part only. Each part card SHALL offer an editable merchant, amount (as a positive value), date, an Expense or Income choice, a category picker and a tag editor like those of the detail panel, and notes; the first part SHALL be labelled as updating the existing transaction and the others as new transactions. The allocation summary SHALL show how much of the transaction's amount is assigned, a progress bar, and whether the amount is fully assigned, has an amount left, or is over, treating income amounts as positive and expense amounts as negative, except that when the transaction being split is a refund (an expense whose amount is positive), expense amounts are positive too. "Split evenly" SHALL share the amount equally among the parts, giving any leftover cent to the first part. "Add part" SHALL add a part with the unassigned amount, up to 20 parts. Every part except the first SHALL have a Remove control while there are more than two parts. While amounts are left unassigned, each part SHALL offer to assign the remaining amount to it. The submit button, labelled with the number of parts, SHALL be enabled only when the parts add up to the transaction's amount exactly, every merchant is non-blank, every amount is greater than zero and every date is valid; an invalid field SHALL show an error beside it. Cancelling, closing the split view or pressing Escape outside a picker SHALL return to the detail panel without saving. Submitting SHALL split the transaction through the API, then show the transaction as first part and add the other parts to the table, and show a notice saying how many transactions it was split into with an Undo control. A failed split SHALL show an error notice and change nothing.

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

#### Scenario: Split a refund
- **WHEN** a user splits a `+$50.00` refund into two Expense parts of `25.00` each
- **THEN** the amount is fully assigned and both parts are saved as refunds of `25.00`
