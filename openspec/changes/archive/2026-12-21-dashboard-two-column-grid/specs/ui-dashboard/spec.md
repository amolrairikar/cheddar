## ADDED Requirements

### Requirement: Dashboard grid columns
The Dashboard SHALL arrange its cards, and their loading placeholders, in at most two columns at every screen width, and in a single column on narrow screens. It SHALL NOT add a third column on larger screens.

#### Scenario: Large screen
- **WHEN** the Dashboard is shown on a screen wide enough for three 440px cards side by side
- **THEN** the cards are shown two per row

#### Scenario: Standard wide screen
- **WHEN** the Dashboard is shown on a wide screen
- **THEN** the cards are shown two per row, in the same order as before

#### Scenario: Narrow screen
- **WHEN** the window is too narrow for two cards
- **THEN** the cards are stacked in one column in the same order

#### Scenario: Loading
- **WHEN** the data is still loading on a large screen
- **THEN** the placeholders use the same two-column layout as the loaded cards, so the layout does not shift when data arrives
