## MODIFIED Requirements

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
