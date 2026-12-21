## MODIFIED Requirements

### Requirement: Transaction detail panel
Activating a row SHALL open a detail panel beside the table on wide screens and as an overlay sheet on narrow screens, which can be closed with its close control or Escape. The panel SHALL show the transaction's merchant, amount and review status in its heading and offer editable merchant, amount (as a positive value), date and an Expense or Income choice; a category picker listing, as colored pills, the categories of the group that matches the transaction's direction (Income categories for an income transaction, Expenses categories for an expense) and also its current category if that is in the other group, the current one selected, with a "+ New" choice; a tag editor showing the tags as removable chips with a field where Enter or a comma adds a tag and Backspace in the empty field removes the last one, and suggestions of tags already used elsewhere; a notes field; a Source section; and buttons to mark the transaction reviewed (or reopen it) and to delete it. Text fields (merchant, amount, date and notes) SHALL be saved when they lose focus or Enter is pressed in them, and the other controls SHALL be saved when used. Saving an amount SHALL store it negative when the transaction's direction is expense and positive when it is income. An invalid amount or date SHALL not be saved and SHALL show an error beside the field. Choosing a category SHALL select it, and choosing the selected category again SHALL clear it. "+ New" SHALL let the user type a category name, create it through the category API and assign it; a name that already exists (ignoring case) SHALL assign the existing category instead. A new category SHALL be created in the Income group when the transaction's direction is income (its type is Income, or its type is unset and its amount is positive) and in the Expenses group when it is an expense, using the direction the panel shows when "+ New" is used. The Source section SHALL show the account name, the original merchant (or "Added manually") and the original amount, and a "Restore original" control, shown only when the merchant, amount or date differs from the original, SHALL set them back to the original values. Marking a transaction reviewed from the panel SHALL close the panel.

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
