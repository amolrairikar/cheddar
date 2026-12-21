## Purpose

Lets the user manage the categories transactions can be assigned to: see them by group, add new ones, and rename, recolor or delete existing ones, from a Categories page under Settings.

## ADDED Requirements

### Requirement: Categories page
The UI SHALL serve a Categories page at the route `#settings/categories`. The page SHALL show the breadcrumb text "Settings" above the heading "Categories". It SHALL NOT show descriptive text under the heading, and SHALL NOT have an add button in the page header. The page SHALL show two sections, "Income" and "Expenses", each with its name, a count of its categories, and a list of its categories ordered by name ignoring case. Each category row SHALL show its color as a dot, its name and its transaction count, such as "11 transactions" or "1 transaction". Each section SHALL end with a row labelled "Add category". The page SHALL load the category list from the API when it opens. It SHALL use the cheddar theme and the Geist typeface.

#### Scenario: Page renders
- **WHEN** a user opens `#settings/categories`
- **THEN** the page shows the heading "Categories", an Income section with Paycheck, Bonus and Stock Plan and an Expenses section with the other defaults, each row with its color dot, name and transaction count, and an "Add category" row ending each section

#### Scenario: No header add button or subtext
- **WHEN** a user opens the page
- **THEN** there is no "Add category" button in the page header and no descriptive text under the heading

#### Scenario: Singular count
- **WHEN** a category has one active transaction
- **THEN** its row says "1 transaction"

#### Scenario: Load failure
- **WHEN** the category list cannot be loaded
- **THEN** the page shows an error message and a Retry button, and Retry loads the list again

### Requirement: Category editor panel
The page SHALL have a side panel beside the sections. While nothing is selected the panel SHALL NOT be shown and no placeholder or hint SHALL take its place. Category rows and the "Add category" rows SHALL show a pointer cursor, which is the only cue that they can be activated. Selecting a category row SHALL open the panel titled "Edit category" with that category's values and mark the row as selected. Activating a section's "Add category" row SHALL open the panel titled "New category" with an empty name, the first palette color, and that section's group. The panel SHALL show a name field, the group as read-only text, a color control and a live preview of the category's pill with its color and name. The color control SHALL offer a palette of 40 swatches, 32 in hues from light to dark and 8 neutrals, a browser color picker, and a text field for a `#rrggbb` value, all editing the same color. The panel's group SHALL NOT be editable, for a new or an existing category. The panel SHALL have a Cancel button and a close button that close it without saving. Its save button SHALL be labelled "Add category" for a new category and "Save changes" for an existing one.

#### Scenario: Nothing selected
- **WHEN** a user opens the page or closes the panel
- **THEN** no panel and no hint text is shown beside the sections

#### Scenario: Select a category
- **WHEN** a user selects the row `Dining`
- **THEN** the panel opens titled "Edit category" with name `Dining`, group Expenses and Dining's color, and the row is marked as selected

#### Scenario: Add to a group
- **WHEN** a user activates the "Add category" row in the Income section
- **THEN** the panel opens titled "New category" with an empty name and the group Income

#### Scenario: Group is read-only
- **WHEN** a user views the panel for any category
- **THEN** the group is shown as text and there is no control to change it

#### Scenario: Color from palette, picker or hex
- **WHEN** a user selects a swatch, chooses a color in the picker, or types `#112233` in the text field
- **THEN** the preview and the other two controls show that color

#### Scenario: Invalid hex
- **WHEN** a user types `#12` in the color text field
- **THEN** an error is shown, the save button is disabled and the previous color is kept

#### Scenario: Cancel
- **WHEN** a user edits a name and activates Cancel
- **THEN** the panel closes and the category is unchanged

### Requirement: Adding and editing a category
Saving a new category SHALL send `POST /categories` with the trimmed name, the color and the section's group; saving an existing one SHALL send `PATCH /categories/{name}` with only the changed name and color, the name URL-encoded. The save button SHALL be disabled while the name is blank after trimming, or matches another category ignoring case, and the panel SHALL say so ("Enter a name." or "A category with this name already exists."). If the API answers 409 the panel SHALL show the same already-exists message. When the name of an existing category is changed and it has transactions, the panel SHALL say that renaming will also update that many transactions. After a successful save the list SHALL show the result, the panel SHALL close, and a status message SHALL confirm it ("Added X under Income." or "Saved X."). If the request fails the panel SHALL stay open with the entered values and show an error.

#### Scenario: Add a category
- **WHEN** a user adds `Pets` in the Expenses section and saves
- **THEN** `POST /categories` is sent with `{"name": "Pets", "group": "Expenses", "color": ...}`, `Pets` appears in Expenses with "0 transactions", the panel closes and a status message says it was added

#### Scenario: Rename with transactions
- **WHEN** a user changes `Dining` to `Eating Out`
- **THEN** the panel says renaming will also update `Dining`'s transactions, and after saving the row is `Eating Out` with the same transaction count

#### Scenario: Change color only
- **WHEN** a user changes only the color of `Gas` and saves
- **THEN** `PATCH /categories/Gas` is sent with only `color`

#### Scenario: Blank or duplicate name
- **WHEN** a user clears the name, or types `travel` while `Travel` exists
- **THEN** the save button is disabled and the panel shows the matching message

#### Scenario: Name with a slash
- **WHEN** a user changes the color of `Mortgage/Rent` and saves
- **THEN** the request goes to `/categories/Mortgage%2FRent`

#### Scenario: Save fails
- **WHEN** the API responds 500 to a save
- **THEN** the panel stays open with the entered values and shows an error

### Requirement: Deleting a category
For an existing category the panel SHALL have a "Delete category" button, separated from the other controls. Activating it SHALL replace it with a confirmation that names the category and says what happens: "Its N transactions will become Uncategorized." when it has transactions, or that no transactions use it. The confirmation SHALL have "Yes, delete" and "Keep it" buttons. "Yes, delete" SHALL send `DELETE /categories/{name}`; on success the category SHALL disappear from the list, the panel SHALL close and a status message SHALL confirm the deletion. "Keep it" SHALL return to the panel without deleting. A new category's panel SHALL NOT have a delete button. If the request fails the panel SHALL stay open and show an error.

#### Scenario: Delete with transactions
- **WHEN** a user selects `Streaming`, which has 11 transactions, activates "Delete category" and then "Yes, delete"
- **THEN** the confirmation says its 11 transactions will become Uncategorized, `DELETE /categories/Streaming` is sent, `Streaming` leaves the list and a status message says it was deleted

#### Scenario: Delete unused
- **WHEN** a user starts deleting `Miscellaneous`, which has no transactions
- **THEN** the confirmation says no transactions use it

#### Scenario: Keep it
- **WHEN** a user activates "Delete category" and then "Keep it"
- **THEN** the category is not deleted and the panel shows its normal controls

#### Scenario: New category has no delete
- **WHEN** a user opens the panel for a new category
- **THEN** there is no "Delete category" button

### Requirement: Accessibility of the Categories page
Every control on the page SHALL be keyboard-operable and have an accessible name, including the icon-only close button and each color swatch. Selected category rows and the chosen swatch SHALL be exposed as pressed. The name and color text fields SHALL have visible labels. Text SHALL have a contrast ratio of at least 4.5:1 against its background. Status and error messages SHALL be announced.

#### Scenario: Keyboard use
- **WHEN** a user tabs to a category row and presses Enter
- **THEN** the panel opens for that category

#### Scenario: Swatch names
- **WHEN** a user inspects a color swatch
- **THEN** it has an accessible name naming its color and is exposed as pressed when chosen
