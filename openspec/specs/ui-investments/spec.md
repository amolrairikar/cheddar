## Purpose

Shows the user how their investments have grown and what each account holds, using the positions the API has stored, on a page in the cheddar theme.

## Requirements

### Requirement: Investments page layout
The UI SHALL serve an Investments page at the route `#investments`, and as its default page when no route is given. The page SHALL have a sidebar containing the cheddar logo and wordmark and a navigation list with Dashboard, Transactions and Investments entries, each with an icon, where the entry for the page being shown is marked as the current page (the Investments entry, on this page); the main area SHALL contain the growth chart section followed by the positions section. On wide screens the sidebar SHALL be visible and the user SHALL be able to collapse it to a narrow rail showing only icons and expand it again. On narrow screens the sidebar SHALL be hidden and SHALL open as an overlay from a visible trigger button. The page SHALL use the cheddar theme: a cream background, cheddar-yellow accents and dark brown text.

#### Scenario: Page renders
- **WHEN** a user opens the UI in a browser on a wide screen
- **THEN** the Investments page renders with the sidebar, the growth chart section and the positions section, and the Investments navigation entry is marked as current

#### Scenario: Collapse the sidebar
- **WHEN** a user activates the sidebar toggle on a wide screen
- **THEN** the sidebar shrinks to an icon-only rail, the navigation entries remain reachable by their icons with accessible names, and activating the toggle again restores the full sidebar

#### Scenario: Narrow screen
- **WHEN** the page is opened on a narrow screen
- **THEN** the sidebar is hidden, a trigger button is visible, and activating it opens the navigation as an overlay that can be dismissed

#### Scenario: Theme colors unchanged
- **WHEN** the page renders
- **THEN** the background is cream, accents are cheddar yellow, and text is dark brown, as before the sidebar was introduced

#### Scenario: Reached from another page
- **WHEN** a user on the Transactions page activates the Investments entry in the sidebar
- **THEN** the Investments page is shown with the Investments entry marked as current and the Transactions entry no longer marked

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
The page SHALL list the current positions, meaning each account's newest snapshot, grouped by account in one nested view on the page. Each account SHALL be a collapsible row showing its name, total value and its share of the total across accounts, and expanding it SHALL list its positions with the columns Holding, Shares, Price, Value and Allocation. When the account has a friendly name, the row SHALL show it in parentheses after the account name, as in `Fidelity 1234 (Roth IRA)`; otherwise the row SHALL show the account name alone. Allocation SHALL be the position's share of its account's value, shown as a percentage with a proportional bar. Accounts SHALL start expanded, and positions within an account SHALL be ordered by value, largest first. The page SHALL also show the total value of all accounts. The row SHALL NOT show the stored `account_type`, which is a raw institution code rather than a label. The page SHALL NOT use account tiles or an account dropdown to choose what is shown.

#### Scenario: Accounts listed
- **WHEN** the API returns positions for two accounts
- **THEN** the page shows two account rows, each with name, value and share of total, both expanded, and no account type

#### Scenario: Friendly name shown
- **WHEN** the API returns positions for `Fidelity 1234` with `account_friendly_name` `Roth IRA`
- **THEN** the account row reads `Fidelity 1234 (Roth IRA)`

#### Scenario: No friendly name
- **WHEN** an account's positions have `account_friendly_name` `null`
- **THEN** the account row shows `Fidelity 5678` with no parentheses

#### Scenario: Collapse an account
- **WHEN** a user activates an expanded account row's expand/collapse control
- **THEN** that account's positions are hidden, the control reports itself as collapsed, and other accounts are unchanged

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
Range options and account rows SHALL be keyboard-operable controls that expose their selected or expanded state. The chart SHALL have a text alternative stating the range and the first and last values. Text SHALL have a contrast ratio of at least 4.5:1 against its background. The sidebar trigger and navigation entries SHALL be keyboard-operable and have accessible names, including when the sidebar is collapsed to icons.

#### Scenario: Keyboard use
- **WHEN** a user tabs to a range option or an account row and presses Enter or Space
- **THEN** it is activated the same way as a click

#### Scenario: Collapsed sidebar names
- **WHEN** the sidebar is collapsed to icons
- **THEN** each navigation entry still has an accessible name and the current page is still exposed as current

### Requirement: Rename an account inline
Each account row SHALL have an edit button, separate from the expand/collapse control so that using one does not trigger the other, with an accessible name that identifies the account. Activating it SHALL replace the account's title with a text input holding the current friendly name (empty if none), focused with its text selected, plus Save and Cancel buttons. The input SHALL accept at most 50 characters. Save, or Enter in the input, SHALL send the trimmed text to the API, and an empty text SHALL clear the name. Cancel, or Escape in the input, SHALL close the editor without sending anything. While a save is in progress the editor SHALL not accept another save. After a successful save the editor SHALL close, the row SHALL show the new name (or none, when cleared), and the page SHALL briefly confirm the change in a status message. If the save fails, the editor SHALL stay open with the entered text, and the page SHALL show an error message. The editor SHALL NOT show helper text beneath the input. Only one account SHALL be edited at a time.

#### Scenario: Open editor
- **WHEN** a user activates the edit button of account `Fidelity 1234`, which has the friendly name `Roth IRA`
- **THEN** a focused input containing `Roth IRA` with its text selected, a Save button and a Cancel button appear in that row, and the row's positions keep their expanded or collapsed state

#### Scenario: Editing does not collapse
- **WHEN** a user activates the edit button on an expanded account
- **THEN** the account stays expanded

#### Scenario: Save with Enter
- **WHEN** a user types `Brokerage` in the input and presses Enter
- **THEN** the page sends `Brokerage` to the API, closes the editor, shows `Fidelity 1234 (Brokerage)` and confirms the change

#### Scenario: Save with button
- **WHEN** a user types `Roth IRA` and activates Save
- **THEN** the row shows `Fidelity 1234 (Roth IRA)`

#### Scenario: Clear the name
- **WHEN** a user empties the input and saves
- **THEN** the API is told to clear the name and the row shows `Fidelity 1234` with no parentheses

#### Scenario: Cancel
- **WHEN** a user types a new name and presses Escape or activates Cancel
- **THEN** the editor closes, nothing is sent to the API and the row is unchanged

#### Scenario: Length limit
- **WHEN** a user types more than 50 characters
- **THEN** the input holds only the first 50

#### Scenario: Save fails
- **WHEN** the API responds with an error to a save
- **THEN** the editor stays open with the typed text and an error message is shown

#### Scenario: One editor at a time
- **WHEN** an editor is open on one account and the user activates another account's edit button
- **THEN** the first editor closes without saving and the second opens

#### Scenario: Keyboard use
- **WHEN** a user tabs to an edit button and presses Enter or Space
- **THEN** the editor opens as with a click
