## MODIFIED Requirements

### Requirement: Transactions page
The UI SHALL serve a Transactions page at the route `#transactions`. The page SHALL have the heading "Transactions", a "Sync Transactions" button, an "Add transaction" button, a toolbar, a table of transactions and a pagination footer. It SHALL NOT show summary tiles or descriptive subtext under the heading. The page SHALL load every active transaction and the category list from the API once when it opens, and SHALL perform all searching, filtering, sorting and pagination in the browser from that data. The only later requests to list transactions or categories SHALL be the retry after a failed load and the reload after a sync. The page SHALL use a wider content area than the Investments page and the cheddar theme.

#### Scenario: Page renders
- **WHEN** a user opens `#transactions`
- **THEN** the page shows the heading, the "Sync Transactions" and "Add transaction" buttons, the toolbar, the table and the pagination footer, with Transactions marked as current in the sidebar

#### Scenario: Data loaded once
- **WHEN** a user searches, filters, sorts or changes page
- **THEN** no further request is made to list transactions

## ADDED Requirements

### Requirement: Sync transactions
Activating "Sync Transactions" SHALL ask the API to refresh from the mailbox (`POST /refresh`). While the request is in flight the button SHALL be disabled and show a spinner and the label "Syncing…", so only one sync can be started from the page. When the sync succeeds, the page SHALL show a notice stating how many new transactions were synced, adding how many emails could not be parsed when that number is above zero, with a close (x) control on its right side that dismisses it before it closes by itself, and SHALL then reload the transactions and the category list from the API and replace what is shown. The reload SHALL NOT show the loading skeleton, and SHALL NOT close an open detail panel, change the selected tab, filters, sort or page size, or clear the selection. When the API answers that a refresh is already in progress (409), the page SHALL show the notice "A sync is already in progress." When the sync fails for any other reason, the page SHALL show the error notice "Could not sync transactions." and SHALL leave the transactions on screen unchanged. In every case the button SHALL be enabled again once the request ends.

#### Scenario: Sync finds new transactions
- **WHEN** a user activates "Sync Transactions" and the API reports 3 parsed transactions and 0 failed emails
- **THEN** a notice reads "Synced 3 new transactions", the transactions are reloaded and the new ones are listed when they satisfy the current filters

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
