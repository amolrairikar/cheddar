## MODIFIED Requirements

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
