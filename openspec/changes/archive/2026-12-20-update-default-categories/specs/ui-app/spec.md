## MODIFIED Requirements

### Requirement: Page routing
The UI SHALL show one page at a time, chosen by the URL hash: `#investments` shows the Investments page, `#transactions` shows the Transactions page and `#settings/categories` shows the Settings Categories page. With no hash, or an unknown one, the UI SHALL show the Investments page. Changing the hash, including with the browser's back and forward buttons, SHALL switch the page without reloading it. The sidebar's Investments and Transactions entries SHALL be links to their hashes and SHALL mark the entry for the page being shown as current. The sidebar SHALL also have a Settings section, headed "Settings" with a settings icon, below those entries. The heading SHALL NOT be a link. The section's first subsection SHALL be a Categories link to `#settings/categories`, indented under the heading, and SHALL be marked as current when the Settings Categories page is shown. The Dashboard entry SHALL remain a placeholder that does not change the page. The UI SHALL NOT need a routing library.

#### Scenario: Default page
- **WHEN** a user opens the UI with no hash
- **THEN** the Investments page is shown

#### Scenario: Navigate by the sidebar
- **WHEN** a user activates the Transactions entry in the sidebar
- **THEN** the Transactions page is shown, the address ends in `#transactions` and the Transactions entry is marked as current

#### Scenario: Navigate to Settings
- **WHEN** a user activates the Categories entry under Settings in the sidebar
- **THEN** the Settings Categories page is shown, the address ends in `#settings/categories` and the Categories entry is marked as current

#### Scenario: Settings heading is not a link
- **WHEN** a user activates the "Settings" heading in the sidebar
- **THEN** the page does not change

#### Scenario: Direct link
- **WHEN** a user opens the UI at an address ending in `#transactions`
- **THEN** the Transactions page is shown

#### Scenario: Direct link to settings
- **WHEN** a user opens the UI at an address ending in `#settings/categories`
- **THEN** the Settings Categories page is shown

#### Scenario: Back button
- **WHEN** a user navigates from Investments to Transactions and presses the browser's back button
- **THEN** the Investments page is shown and its entry is marked as current

#### Scenario: Unknown hash
- **WHEN** a user opens the UI at an address ending in `#nowhere`
- **THEN** the Investments page is shown
