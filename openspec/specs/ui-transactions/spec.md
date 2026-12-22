## Purpose

Lets the user work through the transactions the app has collected: see which still need review, categorize, tag and annotate them, correct their details, add ones the email parser missed, and find any transaction by searching and filtering.

## Requirements

### Requirement: Transactions page
The UI SHALL serve a Transactions page at the route `#transactions`. The page SHALL have the heading "Transactions", a "Sync Transactions" button, an "Add transaction" button, a toolbar, a table of transactions and a pagination footer. It SHALL NOT show summary tiles or descriptive subtext under the heading. The page SHALL load every active transaction and the category list from the API once when it opens, and SHALL perform all searching, filtering, sorting and pagination in the browser from that data. The only later requests to list transactions or categories SHALL be the retry after a failed load and the reload after a sync. The page SHALL use a wider content area than the Investments page and the cheddar theme.

#### Scenario: Page renders
- **WHEN** a user opens `#transactions`
- **THEN** the page shows the heading, the "Sync Transactions" and "Add transaction" buttons, the toolbar, the table and the pagination footer, with Transactions marked as current in the sidebar

#### Scenario: Data loaded once
- **WHEN** a user searches, filters, sorts or changes page
- **THEN** no further request is made to list transactions

### Requirement: Review tabs
The page SHALL offer the tabs Needs review, Reviewed and All, exactly one selected at a time, with All selected when the page opens, except that an address whose hash query has `tab=review` SHALL open the page with Needs review selected and the date range set to All time, so every unreviewed transaction is listed. Needs review SHALL list transactions that have not been marked reviewed, Reviewed SHALL list those that have, and All SHALL list both. Each tab SHALL show a count of the transactions that match the current search and filters, ignoring the tabs themselves, and the counts SHALL update as transactions are reviewed, edited, added or deleted.

#### Scenario: Default tab
- **WHEN** the page opens
- **THEN** All is selected

#### Scenario: Needs review tab
- **WHEN** a user selects Needs review
- **THEN** only transactions that have not been reviewed are listed

#### Scenario: Open on Needs review by link
- **WHEN** a user opens the UI at an address ending in `#transactions?tab=review`
- **THEN** the Transactions page is shown with Needs review selected, the date range reads All time and the Needs review count equals the number of unreviewed transactions

#### Scenario: Unknown tab in link
- **WHEN** the address ends in `#transactions?tab=nowhere`
- **THEN** the Transactions page is shown with All selected and its usual date range

#### Scenario: Counts follow filters
- **WHEN** 5 of 12 matching transactions are unreviewed and a user searches for text that matches 3 transactions, 1 of them unreviewed
- **THEN** the counts read Needs review 1, Reviewed 2 and All 3

#### Scenario: Count updates after review
- **WHEN** a user marks an unreviewed transaction reviewed
- **THEN** the Needs review count drops by one and the Reviewed count rises by one

### Requirement: Search
The page SHALL have a search box spanning the full width of the first toolbar line. A transaction SHALL match a search when every whitespace-separated word of it appears, ignoring case, in the transaction's merchant, original merchant, notes, category, account name, tags or amount. An empty search SHALL match every transaction.

#### Scenario: Search by merchant
- **WHEN** a user types `uber`
- **THEN** transactions whose merchant or original merchant contains `uber` in any letter case are listed

#### Scenario: Search by note and tag
- **WHEN** a user types `birthday` and a transaction has the note `Birthday dinner` and another has the tag `birthday`
- **THEN** both are listed

#### Scenario: Several words
- **WHEN** a user types `uber transport`
- **THEN** only transactions that match both words, in any of the searched fields, are listed

### Requirement: Filters
The second toolbar line SHALL offer a date-range control and selects for category, account, tag and type. A transaction SHALL be listed only when it satisfies every active filter. The category select SHALL list the categories from the API and an Uncategorized choice that matches transactions with no category. The account select SHALL list the accounts present in the loaded transactions, by the name shown for the account (its friendly name when set, otherwise its original name). The tag select SHALL list the tags present in the loaded transactions. The type select SHALL offer "Income & expenses" (no filter), Expenses and Income. The page SHALL NOT offer filtering by amount range. Each active filter other than the default date range, and each non-empty search, SHALL appear as a removable chip below the toolbar reading `Category: <name>`, `Account: <name>`, `Tag: #<tag>`, `Type: <Expense or Income>` or `Search: <text>`, a date chip when the date range is not the default, and a "Clear all" control that removes them all and restores the default date range. Changing a filter or search SHALL return the table to its first page.

#### Scenario: Category filter and chip
- **WHEN** a user selects the category Transport
- **THEN** only transactions with category Transport are listed and a chip reads `Category: Transport`

#### Scenario: Uncategorized
- **WHEN** a user selects Uncategorized
- **THEN** only transactions with no category are listed

#### Scenario: Remove a chip
- **WHEN** a user removes the chip `Tag: #work`
- **THEN** the tag filter is cleared and the list updates

#### Scenario: Clear all
- **WHEN** a user has a search, a category filter and a custom date range and activates Clear all
- **THEN** all chips disappear, the search box is empty and the date range is the last 30 days

#### Scenario: Filters combine
- **WHEN** a user selects category Dining and type Expenses
- **THEN** only expense transactions in the Dining category are listed

#### Scenario: Back to first page
- **WHEN** a user is on page 3 and selects a category
- **THEN** the table shows page 1 of the filtered list

### Requirement: Date range filter
The date-range control SHALL be a button showing only the selected dates, for example `Nov 20 – Dec 19, 2026`, or `All time` when no range is set. Activating it SHALL open a popover with the presets Last 7 days, Last 30 days, This month, Last month, This year and All time, and a calendar in which the user picks a start date and then an end date, in either order. The preset matching the current range SHALL be shown as selected in the popover. Choosing a preset or completing a custom range SHALL apply it and close the popover. The default range SHALL be the 30 days ending today, today and the other presets being computed from the current date. A transaction SHALL satisfy the filter when its date (its edited date if it has one, otherwise the date of its timestamp) is within the range, inclusive of both ends. The popover SHALL close on Escape or a click outside it.

#### Scenario: Default range
- **WHEN** the page opens on 19 December 2026
- **THEN** the button reads `Nov 20 – Dec 19, 2026` and only transactions dated within that range are listed

#### Scenario: Button shows dates only
- **WHEN** the selected range is Last 30 days
- **THEN** the button does not contain the words "Last 30 days", which appear only inside the open popover

#### Scenario: Preset
- **WHEN** a user opens the popover and chooses This year
- **THEN** the range becomes 1 January to 31 December of the current year, the popover closes and the button shows those dates

#### Scenario: Custom range
- **WHEN** a user picks 5 Nov and then 12 Nov in the calendar
- **THEN** the range becomes Nov 5 to Nov 12 and transactions dated on those days and between them are listed

#### Scenario: Reverse order
- **WHEN** a user picks 12 Nov and then 5 Nov
- **THEN** the range is still Nov 5 to Nov 12

#### Scenario: All time
- **WHEN** a user chooses All time
- **THEN** transactions of every date are listed and the button reads `All time`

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

### Requirement: Review status
Each row SHALL show whether its transaction has been reviewed. An unreviewed transaction SHALL show a yellow outlined dot with an empty fill, a small "Review" label beside the merchant and a light tint on the row. A reviewed transaction SHALL show a solid green dot containing a white check and no label or tint. Activating the dot SHALL toggle the transaction between reviewed and unreviewed without opening the panel. Every status control SHALL have an accessible name that says what activating it does.

#### Scenario: Unreviewed row
- **WHEN** a transaction has not been reviewed
- **THEN** its row shows the outlined yellow dot, the "Review" label and the tint

#### Scenario: Reviewed row
- **WHEN** a transaction has been reviewed
- **THEN** its row shows the solid green dot with a check and no "Review" label

#### Scenario: Toggle from the table
- **WHEN** a user activates the dot of an unreviewed transaction
- **THEN** the transaction is saved as reviewed, the row changes to the reviewed look, and the panel does not open

### Requirement: Pagination
The table SHALL show 15 rows per page by default, and a footer SHALL show the range being shown and the total (for example `Showing 1–15 of 41`), previous and next controls, page numbers (with an ellipsis when there are more than seven pages) and a rows-per-page choice of 10, 15, 25 and 50. Changing the rows per page, the tab, the search, a filter or the sort order SHALL return the table to the first page. The footer SHALL be hidden when no transactions are listed. When the current page no longer exists, for example after the last row of it is deleted, the table SHALL show the last page that does.

#### Scenario: Footer text
- **WHEN** 41 transactions match and the first page is shown
- **THEN** the footer reads `Showing 1–15 of 41` and offers three pages

#### Scenario: Change rows per page
- **WHEN** a user chooses 25 rows per page
- **THEN** the first 25 matching transactions are shown and the footer reads `Showing 1–25 of 41`

#### Scenario: Page vanishes
- **WHEN** a user deletes the only row on the last page
- **THEN** the table shows the new last page

#### Scenario: Selecting rows
- **WHEN** a user activates the header checkbox
- **THEN** every row on the current page is selected and rows on other pages are not

### Requirement: Bulk actions
When one or more rows are selected, a bar SHALL show how many are selected and offer Mark reviewed, a Set category choice, an Add tag field with an Add control, Delete, and Cancel (which clears the selection). Each action SHALL apply to every selected transaction, SHALL report how many succeeded, and SHALL clear the selection. If some requests fail, the page SHALL keep the successful changes and report how many failed. Changing tab SHALL clear the selection.

#### Scenario: Mark several reviewed
- **WHEN** a user selects three unreviewed rows and activates Mark reviewed
- **THEN** all three are saved as reviewed and a notice says `Marked 3 as reviewed`

#### Scenario: Set category
- **WHEN** a user selects two rows and chooses the category Health
- **THEN** both transactions are saved with category Health

#### Scenario: Add tag
- **WHEN** a user selects two rows, types `trip` and activates Add
- **THEN** both transactions gain the tag `trip` and keep their other tags

#### Scenario: Partial failure
- **WHEN** a bulk action succeeds for 2 of 3 transactions and fails for 1
- **THEN** the 2 changes are kept and a notice says that 1 failed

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

### Requirement: Add a transaction
Activating "Add transaction" SHALL open the detail panel in add mode, showing the same fields as for an existing transaction (merchant, amount, date, Expense or Income choice, category, tags and notes) plus an account field, but not the status, Source or delete controls, and with "Add transaction" and Cancel buttons. The date SHALL default to today, the type to Expense and the account to the first account in the account list, which SHALL offer every account present in the loaded transactions and let the user type a new account name. Adding SHALL require a merchant and an amount greater than zero and SHALL otherwise show what is missing and create nothing. The amount SHALL be saved negative for an expense and positive for income. The new transaction SHALL be created through the API, SHALL start as needing review, SHALL be shown in the panel as an ordinary transaction once created, and SHALL appear in the table when it satisfies the current filters. Cancel and Escape SHALL discard the draft.

#### Scenario: Add an expense
- **WHEN** a user enters merchant `Corner Bakery`, amount `12.50`, category Dining and activates "Add transaction"
- **THEN** a transaction is created with amount `-12.50`, type Expense and category Dining, a notice confirms it, and it needs review

#### Scenario: Missing fields
- **WHEN** a user activates "Add transaction" with no merchant
- **THEN** nothing is created and a message asks for a merchant

#### Scenario: Draft discarded
- **WHEN** a user fills in the form and activates Cancel
- **THEN** the panel closes and no transaction is created

#### Scenario: Hidden by filters
- **WHEN** a new transaction is dated outside the selected date range
- **THEN** it is created but not listed, and the notice says it is hidden by the current filters

### Requirement: Sync transactions
Activating "Sync Transactions" SHALL ask the API to refresh from the mailbox (`POST /refresh`). While the request is in flight the button SHALL be disabled and show a spinner and the label "Syncing…", so only one sync can be started from the page. When the sync succeeds, the page SHALL show a notice stating how many new transactions were synced, adding how many emails could not be parsed when that number is above zero, with a close (x) control that sits wholly inside the notice's rectangle, on its right side, that shows a slightly darker background while hovered, like the page's other buttons, and dismisses the notice before it closes by itself, and SHALL then reload the transactions and the category list from the API and replace what is shown. The reload SHALL NOT show the loading skeleton, and SHALL NOT close an open detail panel, change the selected tab, filters, sort or page size, or clear the selection. When the API answers that a refresh is already in progress (409), the page SHALL show the notice "A sync is already in progress." When the sync fails for any other reason, the page SHALL show the error notice "Could not sync transactions." and SHALL leave the transactions on screen unchanged. In every case the button SHALL be enabled again once the request ends.

#### Scenario: Sync finds new transactions
- **WHEN** a user activates "Sync Transactions" and the API reports 3 parsed transactions and 0 failed emails
- **THEN** a notice reads "Synced 3 new transactions", the transactions are reloaded and the new ones are listed when they satisfy the current filters

#### Scenario: Close control is inside the notice
- **WHEN** the sync notice is showing
- **THEN** its close control lies entirely within the notice's bounds, on the right side

#### Scenario: Dismiss the notice
- **WHEN** the sync notice is showing and a user activates its close control
- **THEN** the notice closes immediately

#### Scenario: Sync finds nothing
- **WHEN** a user activates "Sync Transactions" and the mailbox has no pending emails
- **THEN** a notice reads "Synced 0 new transactions" and the list is unchanged

#### Scenario: Some emails fail to parse
- **WHEN** the API reports 2 parsed transactions and 1 failed email
- **THEN** the notice reads "Synced 2 new transactions; 1 email could not be parsed"

#### Scenario: Sync in progress
- **WHEN** a sync request has been sent and has not finished
- **THEN** the button is disabled, shows a spinner and "Syncing…", and activating it again sends no second request

#### Scenario: Reload keeps the view
- **WHEN** a sync finishes while a user has a transaction open in the detail panel, a filter applied and rows selected
- **THEN** the panel, filter and selection are unchanged and no skeleton is shown

#### Scenario: Another refresh is running
- **WHEN** the API answers the sync request with 409
- **THEN** a notice reads "A sync is already in progress." and the list is unchanged

#### Scenario: Sync fails
- **WHEN** the API cannot be reached or answers the sync request with an error other than 409
- **THEN** an error notice reads "Could not sync transactions.", the list is unchanged and the button is enabled again

### Requirement: Undo
After editing a transaction in the panel, categorizing or tagging transactions in bulk, marking several transactions reviewed in bulk, deleting transactions, or adding a transaction, the page SHALL show a notice with an Undo control for several seconds. Marking a single transaction reviewed or unreviewed, from its row or from the panel, SHALL NOT show a notice. Undoing an edit or a bulk change SHALL save the previous values. Undoing a delete SHALL restore the deleted transactions through the API with their values, tags and review status. Undoing an add SHALL delete the new transaction. Deleting a transaction, from the panel or in bulk, SHALL remove it from the table, and SHALL close the panel if it was open for it.

#### Scenario: Undo a delete
- **WHEN** a user deletes a transaction and activates Undo in the notice
- **THEN** the transaction returns to the table with its tags, notes and review status as before

#### Scenario: Undo a review
- **WHEN** a user marks several selected transactions reviewed in bulk and activates Undo
- **THEN** they all need review again

#### Scenario: Undo an add
- **WHEN** a user adds a transaction and activates Undo
- **THEN** the transaction is removed from the table

#### Scenario: Single review toggle shows no notice
- **WHEN** a user marks one transaction reviewed or unreviewed from its row dot or from the panel and the save succeeds
- **THEN** the row changes to its new look and no notice is shown

### Requirement: Loading, empty and error states
While the transactions load, the page SHALL show a skeleton in place of the table. If loading fails, the page SHALL show an error message with a retry control that loads again. When the Needs review tab is selected, no filter or search is active and nothing needs review, the table area SHALL read "Inbox zero". When no transaction matches otherwise, it SHALL read "No matching transactions" with a control that clears the filters. When saving a change fails, the page SHALL show an error notice, keep the previous values and leave the transaction unchanged on screen.

#### Scenario: Loading
- **WHEN** the page has requested transactions and none have arrived
- **THEN** a skeleton is shown

#### Scenario: Load failure and retry
- **WHEN** the API cannot be reached and a user activates retry after it recovers
- **THEN** the transactions load and the table is shown

#### Scenario: Inbox zero
- **WHEN** every transaction has been reviewed, the Needs review tab is selected and no search or filter is active
- **THEN** the table area reads "Inbox zero"

#### Scenario: No matches
- **WHEN** a search matches nothing
- **THEN** the table area reads "No matching transactions" with a control that clears the search and filters

#### Scenario: Save failure
- **WHEN** a user marks a transaction reviewed and the request fails
- **THEN** an error notice is shown and the row still looks unreviewed

### Requirement: Accessibility of the Transactions page
Tabs, filters, sort headers, row checkboxes, status dots, pagination controls and the panel's controls SHALL be keyboard-operable and have accessible names. Tabs SHALL expose their selected state, and the active row and the current page number SHALL be exposed as current. The panel SHALL return focus to the row it was opened from when it closes. Text SHALL have a contrast ratio of at least 4.5:1 against its background, and status SHALL NOT be conveyed by color alone: the review state SHALL also differ by shape (outline, check) and label, and income and expense SHALL also differ by sign.

#### Scenario: Keyboard row selection
- **WHEN** a user tabs to a row's checkbox and presses Space
- **THEN** the row is selected

#### Scenario: Focus returns
- **WHEN** a user opens a row, then closes the panel with Escape
- **THEN** focus returns to that row

#### Scenario: Not color alone
- **WHEN** a user views a reviewed and an unreviewed row without color
- **THEN** the two are still distinguishable by the check, the outline and the "Review" label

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

### Requirement: Split indicator
The transaction table SHALL mark each transaction that is part of a split, as reported by its `split_group_id`, with the split icon by its merchant, named "Split transaction" for assistive technology, and SHALL NOT mark any other transaction.

#### Scenario: Icon shown
- **WHEN** a transaction has been split into two
- **THEN** both rows show the split icon

#### Scenario: No icon
- **WHEN** a transaction was never split
- **THEN** its row shows no split icon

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

### Requirement: Create rule from edits
The transaction detail panel SHALL show a "Create rule" card when the transaction's `pinned_fields` include at least one of `merchant`, `category`, `transaction_type`, `notes` and `tags`, and the transaction is not part of a split. Having only `reviewed` pinned SHALL NOT show it. The card SHALL name the fields changed in words (category, merchant, type, notes, tags), such as "You changed category and tags on this transaction." with a "Create rule" button. It SHALL appear as soon as such an edit is saved and stay while the panel is open, and saving an edit SHALL NOT show a message offering a rule. Activating the button SHALL replace the panel's contents with a "Create rule" view with a back button and a close button.

The view SHALL show the rule form of the Rules page, prefilled with: the name set to the transaction's merchant; one condition, merchant contains the transaction's original merchant; and "Set fields" with, for each pinned field that has a value on the transaction, its action switched on with that value (category, merchant name when it differs from the original, tags, type, notes). Mark reviewed SHALL be offered but not switched on. The view SHALL say that the rule overwrites those fields on every matching transaction, including ones edited by hand, in a short line above the form. The view's save button SHALL be labelled "Create rule", disabled with the reason shown while the rule is not valid, and a Cancel button SHALL return to the panel without creating anything.

Creating SHALL send `POST /rules` with the form's name, conditions and actions. On success the panel SHALL return to the transaction's details, the transactions SHALL be loaded again so that the rule's changes show, and a message SHALL say how many transactions changed (and, when above zero, how many were skipped because they are reviewed or already split), with a "View rules" action that opens `#settings/rules`. On failure the view SHALL stay open with the entered values and show an error.

#### Scenario: Card appears after an edit
- **WHEN** a user changes a transaction's category in the panel
- **THEN** the panel shows a card saying "You changed category on this transaction." with a "Create rule" button, and the confirmation message for the edit has no rule action

#### Scenario: Card grows with more edits
- **WHEN** the user then adds a tag
- **THEN** the card says "You changed category and tags on this transaction."

#### Scenario: Review alone does not show the card
- **WHEN** a user only marks a transaction reviewed
- **THEN** no "Create rule" card is shown

#### Scenario: No card for a split
- **WHEN** a user opens a transaction that belongs to a split
- **THEN** no "Create rule" card is shown

#### Scenario: Prefilled form
- **WHEN** a user who renamed `STARBUCKS #4412` to `Starbucks` and set category Dining and tag coffee activates "Create rule"
- **THEN** the view shows the name `Starbucks`, the condition merchant contains `STARBUCKS #4412`, and Rename merchant (`Starbucks`), Set category (Dining) and Add tags (coffee) switched on, with Mark reviewed available but off

#### Scenario: Preview counts past transactions
- **WHEN** the prefilled rule would change 11 past transactions, some of them edited by hand
- **THEN** the preview says "11 would change" in its summary and shows no skipped part

#### Scenario: Create the rule
- **WHEN** the user creates the rule
- **THEN** `POST /rules` is sent, the panel returns to the details, the transactions are loaded again, and a message with a "View rules" action reports the changes

#### Scenario: Cancel
- **WHEN** the user activates Cancel in the view
- **THEN** the panel shows the transaction's details again and no rule is created

#### Scenario: Create fails
- **WHEN** the request fails
- **THEN** the view stays open with the entered values and shows an error

### Requirement: Fields set by a rule
When the transaction's `applied_rules` is not empty, the detail panel SHALL show a note naming each rule in the order given and the fields it set, such as "Set by rule “Coffee”: category and tags.", or "Split by rule “Costco”." when the rule split it, each rule name being a link to the Rules page `#settings/rules`. Editing one of those fields by hand SHALL remove it from the note, since the rule no longer sets it. With no applied rules the panel SHALL show no such note.

#### Scenario: Note shown
- **WHEN** a transaction has `applied_rules` of rule `Coffee` with fields category and tags
- **THEN** the panel shows "Set by rule “Coffee”: category and tags." with the name linking to `#settings/rules`

#### Scenario: Split by a rule
- **WHEN** a transaction's applied rule has the field `split`
- **THEN** the panel shows "Split by rule “Costco”."

#### Scenario: Hand edit removes it
- **WHEN** the user changes the category that a rule set
- **THEN** the note no longer lists category

#### Scenario: No note
- **WHEN** no rule set anything on the transaction
- **THEN** no note is shown
