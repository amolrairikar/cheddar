## MODIFIED Requirements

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

## ADDED Requirements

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
