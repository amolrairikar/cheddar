## Purpose

Shows the user how their investments have grown and what each account holds, using the positions the API has stored, on a page in the cheddar theme.

## ADDED Requirements

### Requirement: Investments page layout
The UI SHALL serve an Investments page as its main page. The page SHALL have a header with the cheddar logo and wordmark and a navigation list whose Investments entry is marked as the current page, followed by the growth chart section and the positions section. The page SHALL use the cheddar theme: a cream background, cheddar-yellow accents and dark brown text.

#### Scenario: Page renders
- **WHEN** a user opens the UI in a browser
- **THEN** the Investments page renders with the cheddar header, the growth chart section and the positions section, and the Investments navigation entry is marked as current

### Requirement: Growth chart
The page SHALL show a line chart of total investment value in US dollars over time. Each point SHALL be the sum of `value` across all accounts at one snapshot date, using each account's most recent snapshot on or before that date. The chart SHALL show the full stored history by default. The page SHALL show the latest total value and the dollar and percent change over the selected range.

#### Scenario: Total is summed across accounts
- **WHEN** two accounts have snapshots on 2026-11-01 worth $1,000 and $500
- **THEN** the chart point for 2026-11-01 is $1,500

#### Scenario: Account without a snapshot yet
- **WHEN** account `B` has no snapshot until 2026-11-10
- **THEN** points before 2026-11-10 include only the other accounts

#### Scenario: Default range
- **WHEN** the page loads
- **THEN** the chart shows all stored history and the range selector marks All as selected

#### Scenario: Change over range
- **WHEN** the selected range starts at $10,000 and ends at $11,000
- **THEN** the page shows a change of +$1,000 (+10.0%)

### Requirement: Range selector
The page SHALL offer the ranges 3M, 6M, YTD, 1Y and All, and exactly one SHALL be selected at a time. 3M, 6M and 1Y SHALL show points from that many months before the latest snapshot date onward, and YTD SHALL show points from 1 January of the latest snapshot's year onward. Selecting a range SHALL update the chart, the latest-total change and the axis labels without reloading data from the API. A range with fewer than two points SHALL show the points that exist and its change SHALL be shown as zero.

#### Scenario: Select a range
- **WHEN** a user selects 6M
- **THEN** the chart shows only points from the six months before the latest snapshot date, 6M is marked selected, and the change reflects that range

#### Scenario: Year to date
- **WHEN** the latest snapshot is on 2026-12-15 and a user selects YTD
- **THEN** the chart shows points from 2026-01-01 onward

### Requirement: Chart tooltip
When the pointer is over the chart, the page SHALL highlight the stored point nearest the pointer's horizontal position and show a tooltip with that point's date and dollar amount. The tooltip SHALL stay inside the chart area and SHALL disappear when the pointer leaves the chart.

#### Scenario: Hover shows date and amount
- **WHEN** a user moves the pointer over the chart
- **THEN** a tooltip shows the nearest point's date and total value, with a marker on that point

#### Scenario: Pointer leaves
- **WHEN** the pointer leaves the chart
- **THEN** the tooltip and marker are removed

#### Scenario: Near the right edge
- **WHEN** the nearest point is at the right edge of the chart
- **THEN** the tooltip is fully visible within the chart area

### Requirement: Nested positions by account
The page SHALL list the current positions, meaning each account's newest snapshot, grouped by account in one nested view on the page. Each account SHALL be a collapsible row showing its name, total value and its share of the total across accounts, and expanding it SHALL list its positions with the columns Holding, Shares, Price, Value and Allocation. Allocation SHALL be the position's share of its account's value, shown as a percentage with a proportional bar. Accounts SHALL start expanded, and positions within an account SHALL be ordered by value, largest first. The page SHALL also show the total value of all accounts. The row SHALL NOT show the stored `account_type`, which is a raw institution code rather than a label. The page SHALL NOT use account tiles or an account dropdown to choose what is shown.

#### Scenario: Accounts listed
- **WHEN** the API returns positions for two accounts
- **THEN** the page shows two account rows, each with name, value and share of total, both expanded, and no account type

#### Scenario: Collapse an account
- **WHEN** a user activates an expanded account row
- **THEN** that account's positions are hidden, the row reports itself as collapsed, and other accounts are unchanged

#### Scenario: Position columns
- **WHEN** an account is expanded
- **THEN** each position shows its ticker, shares, price, value, and its allocation percentage with a bar

#### Scenario: Ordering
- **WHEN** an account holds `VTI` worth $100 and `BND` worth $500
- **THEN** `BND` is listed above `VTI`

### Requirement: Loading, empty and error states
While the page waits for the API it SHALL show a loading state. When the API returns no positions it SHALL show an empty state saying no investments have been loaded yet, instead of an empty chart or table. When a request fails or returns a non-200 status it SHALL show an error state with a retry control, and retrying SHALL request the data again.

#### Scenario: Loading
- **WHEN** the positions request has not completed
- **THEN** the page shows a loading state

#### Scenario: No positions
- **WHEN** `GET /positions` returns an empty list
- **THEN** the page shows the empty state and no chart or positions table

#### Scenario: API failure and retry
- **WHEN** the positions request fails and the user activates retry
- **THEN** the page requests the positions again and shows the data if the request succeeds

### Requirement: Accessibility of the page
Range options and account rows SHALL be keyboard-operable buttons that expose their selected or expanded state. The chart SHALL have a text alternative stating the range and the first and last values. Text SHALL have a contrast ratio of at least 4.5:1 against its background.

#### Scenario: Keyboard use
- **WHEN** a user tabs to a range option or an account row and presses Enter or Space
- **THEN** it is activated the same way as a click
