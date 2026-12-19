## MODIFIED Requirements

### Requirement: Investments page layout
The UI SHALL serve an Investments page as its main page. The page SHALL have a sidebar containing the cheddar logo and wordmark and a navigation list with Dashboard, Transactions and Investments entries, each with an icon, where the Investments entry is marked as the current page; the main area SHALL contain the growth chart section followed by the positions section. On wide screens the sidebar SHALL be visible and the user SHALL be able to collapse it to a narrow rail showing only icons and expand it again. On narrow screens the sidebar SHALL be hidden and SHALL open as an overlay from a visible trigger button. The page SHALL use the cheddar theme: a cream background, cheddar-yellow accents and dark brown text.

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

### Requirement: Accessibility of the page
Range options and account rows SHALL be keyboard-operable controls that expose their selected or expanded state. The chart SHALL have a text alternative stating the range and the first and last values. Text SHALL have a contrast ratio of at least 4.5:1 against its background. The sidebar trigger and navigation entries SHALL be keyboard-operable and have accessible names, including when the sidebar is collapsed to icons.

#### Scenario: Keyboard use
- **WHEN** a user tabs to a range option or an account row and presses Enter or Space
- **THEN** it is activated the same way as a click

#### Scenario: Collapsed sidebar names
- **WHEN** the sidebar is collapsed to icons
- **THEN** each navigation entry still has an accessible name and the current page is still exposed as current
