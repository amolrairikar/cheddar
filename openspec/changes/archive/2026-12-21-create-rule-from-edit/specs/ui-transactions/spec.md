## ADDED Requirements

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
