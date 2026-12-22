# ui-settings-rules Specification

## Purpose
Lets the user see, create, edit, switch off, reorder and delete the rules that change transactions automatically, from a Rules page under Settings.

## Requirements

### Requirement: Rules page
The UI SHALL serve a Rules page at the route `#settings/rules`. The page SHALL show the breadcrumb text "Settings" above the heading "Rules", with no caption under the heading. It SHALL load the rules from `GET /rules` when it opens and list them in position order in one card. Each row SHALL show its position number, its name, a one-line summary of its conditions and actions, how many transactions it matches (such as "14 matches" or "1 match"), an on/off switch labelled with the rule's name, and "Move up" and "Move down" buttons. The first row's Move up and the last row's Move down SHALL be disabled. A row for a rule that is off SHALL look dimmed. The card SHALL end with a "New rule" row. With no rules the card SHALL show only that row and a line saying there are no rules yet. While loading the page SHALL show placeholders, and if loading fails it SHALL show an error message and a Retry button that loads again. The page SHALL use the cheddar theme and the Geist typeface.

#### Scenario: Page renders
- **WHEN** a user opens `#settings/rules` and two rules exist
- **THEN** the page shows the heading "Rules" and two rows numbered 1 and 2 with their names, summaries and match counts, and a "New rule" row

#### Scenario: Summary
- **WHEN** a rule has the condition merchant contains `starbucks` and the actions category Dining and tag coffee
- **THEN** its summary reads like "Merchant contains "starbucks" → category Dining, tag coffee"

#### Scenario: Singular match count
- **WHEN** a rule matches one transaction
- **THEN** its row says "1 match"

#### Scenario: No rules
- **WHEN** no rule exists
- **THEN** the page shows a line saying there are no rules yet and the "New rule" row

#### Scenario: Load failure
- **WHEN** the rules cannot be loaded
- **THEN** the page shows an error message and a Retry button, and Retry loads them again

### Requirement: Reordering and switching rules
Activating "Move up" or "Move down" on a row SHALL send `PUT /rules/order` with every rule id in the new order and, on success, show the new order and a status message such as "Moved Coffee to position 1.". Activating a row's switch SHALL send `PATCH /rules/{id}` with only `enabled`, and on success show the rule on or off. Each of these SHALL also report how many transactions changed, such as "3 transactions changed.". While a request is in flight the row's controls SHALL be disabled. If a request fails the list SHALL stay as it was and an error message SHALL be shown.

#### Scenario: Move a rule up
- **WHEN** a user activates "Move up" on the second rule
- **THEN** `PUT /rules/order` is sent with the two ids swapped, the rule becomes first, and a message names its new position

#### Scenario: Switch off
- **WHEN** a user turns off a rule's switch
- **THEN** `PATCH /rules/{id}` is sent with `{"enabled": false}` and the row is dimmed

#### Scenario: Request fails
- **WHEN** a move fails
- **THEN** the rows keep their order and an error message is shown

### Requirement: Rule editor panel
Selecting a rule row SHALL open a side panel beside the list titled "Edit rule" with that rule's values, and mark the row as selected; activating "New rule" SHALL open it titled "New rule" with one empty merchant condition and no actions chosen. While nothing is selected no panel and no hint SHALL be shown. The panel SHALL have a name field; a "When" section with condition rows, each choosing a field (Merchant, Amount, Account or Type), an operator and a value, with a button to remove a row (not the last) and an "Add condition" button (at most 10 conditions); and a "Then" section that is either "Set fields" or "Split". Merchant offers "contains" and "equals", Amount offers "equals", "between" (two values), "at least" and "at most", Account offers "is" and Type offers "is" with Income or Expense. "Set fields" SHALL show six rows, each with a checkbox that includes the action and its input: Category (a choice of existing categories), Merchant name, Tags, Type, Mark reviewed and Notes. "Split" SHALL show parts, each a percent and a category, from 2 to 20, with the last part optionally the remainder, a button to add a part, a button to remove one, and the running total of the percents. The panel SHALL have Cancel and close buttons that close it without saving, and a save button labelled "Create rule" for a new rule and "Save changes" for an existing one.

#### Scenario: Select a rule
- **WHEN** a user selects the rule `Coffee`
- **THEN** the panel opens titled "Edit rule" with its name, conditions and actions, and the row is marked as selected

#### Scenario: New rule
- **WHEN** a user activates "New rule"
- **THEN** the panel opens titled "New rule" with an empty name, one merchant condition with an empty value, and Set fields with nothing included

#### Scenario: Between takes two values
- **WHEN** a user chooses the operator "between" on an amount condition
- **THEN** two value fields are shown

#### Scenario: Split parts
- **WHEN** a user chooses Split, sets the parts to 70 and 30 and checks "remainder" on the last
- **THEN** the total reads 70% and the last part's percent field is replaced by the remainder

#### Scenario: Cancel
- **WHEN** a user edits a name and activates Cancel
- **THEN** the panel closes and the rule is unchanged

### Requirement: Saving a rule
The save button SHALL be disabled, with the reason shown beside it, while the rule is not valid: the name is blank after trimming; a condition has a blank value, a negative or non-numeric amount, or a "between" range whose minimum is above its maximum; "Set fields" has no action included or an included action with no value; or "Split" parts do not add up (without a remainder part the percents must total exactly 100, with one they must total less than 100) or any percent is not above 0. Saving a new rule SHALL send `POST /rules` with the name, conditions and actions, appended at the bottom; saving an existing rule SHALL send `PATCH /rules/{id}` with only what changed. After a successful save the list SHALL show the result, the panel SHALL close and a status message SHALL report how many transactions changed, adding how many were skipped because the user edited them when that is not zero, such as "Saved Coffee. 8 transactions changed, 2 skipped because you edited them.". If the API answers 422 or the request fails the panel SHALL stay open with the entered values and show an error.

#### Scenario: Create a rule
- **WHEN** a user creates `Coffee` with the condition merchant contains `starbucks` and the actions category Dining and tag coffee
- **THEN** `POST /rules` is sent with those conditions and `{"fields": {"category": "Dining", "tags": ["coffee"]}}`, the rule appears last, the panel closes and a message reports the changes

#### Scenario: Only changed fields are patched
- **WHEN** a user changes only the name of an existing rule and saves
- **THEN** `PATCH /rules/{id}` is sent with only `name`

#### Scenario: Invalid rule
- **WHEN** the parts of a split without a remainder total 90
- **THEN** the save button is disabled and the panel says the percents must total 100

#### Scenario: Skipped transactions reported
- **WHEN** a save reports 8 changed and 2 skipped (split transactions a rule left unsplit because they are reviewed or already split)
- **THEN** the message says "8 transactions changed, 2 skipped because they are reviewed or already split"

#### Scenario: Nothing skipped
- **WHEN** a save reports 10 changed and 0 skipped
- **THEN** the message says "10 transactions changed" and does not mention skipping

#### Scenario: Save fails
- **WHEN** the request fails
- **THEN** the panel stays open with the entered values and shows an error

### Requirement: Live preview
While the rule in the panel is valid, the panel SHALL show a preview that it refreshes shortly after each change, from `POST /rules/preview` with the rule as entered (and `rule_id` when editing). It SHALL summarise the result in one sentence that accounts for every matching transaction, for example "14 transactions match: 11 would change, 2 already have these values, 1 skipped because it is reviewed or already split", leaving out the parts that are zero. Below it SHALL list the sample transactions, each with its date, merchant and signed amount (money out and money in told apart) and, for one that would change, each changed field as before → after (for example "Category: Dining → Coffee", "Tags: + coffee", "Split into 2 parts"); a sample transaction that would not change SHALL say "No change" or why it is skipped. When there are more matches than listed, the preview SHALL say how many more there are. With no match it SHALL say so. While the rule is not valid the preview SHALL say it appears once the rule is complete. If the preview request fails the panel SHALL say the preview is unavailable and still allow saving. Previewing SHALL NOT change any stored data.

#### Scenario: Preview shown
- **WHEN** a user enters a valid rule matching 14 transactions, 2 of which already have its result
- **THEN** the panel shows "14 transactions match: 12 would change, 2 already have these values", five sample rows each with date, merchant, amount and its before → after changes, and "and 9 more"

#### Scenario: Preview of a split with skipped transactions
- **WHEN** a user enters a valid split rule matching 14 transactions, 3 of them reviewed
- **THEN** the summary includes "3 skipped because they are reviewed or already split" and a skipped sample row says why

#### Scenario: Money in and out
- **WHEN** a sample transaction is a refund
- **THEN** its amount is shown as money in, not as the same plain number as a purchase

#### Scenario: Incomplete rule
- **WHEN** the rule's value field is empty
- **THEN** no request is sent and the preview says it appears once the rule is complete

#### Scenario: Preview unavailable
- **WHEN** the preview request fails
- **THEN** the panel says the preview is unavailable and the save button stays enabled

### Requirement: Deleting a rule
The panel for an existing rule SHALL have a "Delete rule" button. Activating it SHALL ask what to do with the changes the rule made, offering "Delete and undo its changes", "Delete and keep changes" and "Keep the rule". The first SHALL send `DELETE /rules/{id}`, the second `DELETE /rules/{id}?keep_changes=true`. After success the row SHALL be removed, the panel closed and a message shown such as "Deleted Coffee.". If the rule split transactions, the question SHALL say that they stay split. If the request fails the panel SHALL stay open and show an error.

#### Scenario: Delete and undo
- **WHEN** a user chooses "Delete and undo its changes"
- **THEN** `DELETE /rules/{id}` is sent, the row disappears and the panel closes

#### Scenario: Delete and keep
- **WHEN** a user chooses "Delete and keep changes"
- **THEN** `DELETE /rules/{id}?keep_changes=true` is sent

#### Scenario: Keep the rule
- **WHEN** a user chooses "Keep the rule"
- **THEN** nothing is sent and the question closes
