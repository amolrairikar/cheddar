## Purpose

Provides the cheddar web frontend project that later changes build the dashboard and transaction management screens on. This capability covers the project scaffold; the pages it serves are specified in their own capabilities.

## Requirements

### Requirement: UI project scaffold
The system SHALL include a React + TypeScript frontend project in the `ui/` directory, created from the default Vite React TypeScript template, that can be built into a static bundle and run with a development server. The project SHALL be set up with a component library (shadcn/ui on Tailwind CSS) so that further screens can be assembled from shared, accessible components, and SHALL set its text in the Geist typeface served from the app itself rather than from a third-party font host.

#### Scenario: Production build succeeds
- **WHEN** a developer installs the `ui/` dependencies and runs the build
- **THEN** the build completes without TypeScript or bundling errors and produces a static bundle

#### Scenario: Development server serves the page
- **WHEN** a developer starts the development server
- **THEN** the Dashboard page is served in the browser

#### Scenario: Component library available
- **WHEN** a developer adds a component with the shadcn CLI
- **THEN** it is generated under `ui/src/components/ui/` and builds without further configuration

#### Scenario: Typeface served locally
- **WHEN** the page loads
- **THEN** text renders in Geist and the page makes no request to a third-party font host

### Requirement: Page routing
The UI SHALL show one page at a time, chosen by the URL hash: `#dashboard` shows the Dashboard page, `#investments` shows the Investments page, `#transactions` shows the Transactions page, `#recurring` shows the Recurring page, `#reports` shows the Reports page, `#settings/categories` shows the Settings Categories page and `#settings/rules` shows the Settings Rules page and `#settings/account` shows the Settings Account page. With no hash, or an unknown one, the UI SHALL show the Dashboard page. Changing the hash, including with the browser's back and forward buttons, SHALL switch the page without reloading it. The sidebar's Dashboard, Investments, Transactions, Recurring and Reports entries SHALL be links to their hashes and SHALL mark the entry for the page being shown as current. The sidebar SHALL also have a Settings section, headed "Settings" with a settings icon, below those entries. The heading SHALL NOT be a link. The section's first subsection SHALL be a Categories link to `#settings/categories` its second a Rules link to `#settings/rules` and its third an Account link to `#settings/account`, all indented under the heading; each SHALL be marked as current when its page is shown. The Recurring entry SHALL come after the Investments entry, and the Reports entry after the Recurring entry. A hash MAY carry a query after a `?`; the page SHALL be chosen by the part before the `?` alone, and on the Transactions page `open=<id>` SHALL open the transaction with that id in the detail panel, doing nothing if there is none. The UI SHALL NOT need a routing library.

#### Scenario: Default page
- **WHEN** a user opens the UI with no hash
- **THEN** the Dashboard page is shown and the Dashboard entry is marked as current

#### Scenario: Navigate by the sidebar
- **WHEN** a user activates the Transactions entry in the sidebar
- **THEN** the Transactions page is shown, the address ends in `#transactions` and the Transactions entry is marked as current

#### Scenario: Navigate to Dashboard
- **WHEN** a user activates the Dashboard entry in the sidebar
- **THEN** the Dashboard page is shown, the address ends in `#dashboard` and the Dashboard entry is marked as current

#### Scenario: Direct link to Dashboard
- **WHEN** a user opens the UI at an address ending in `#dashboard`
- **THEN** the Dashboard page is shown

#### Scenario: Navigate to Settings
- **WHEN** a user activates the Categories entry under Settings in the sidebar
- **THEN** the Settings Categories page is shown, the address ends in `#settings/categories` and the Categories entry is marked as current

#### Scenario: Navigate to Rules
- **WHEN** a user activates the Rules entry under Settings in the sidebar
- **THEN** the Settings Rules page is shown, the address ends in `#settings/rules`, the Rules entry is marked as current and the Categories entry is not

#### Scenario: Direct link to rules
- **WHEN** a user opens the UI at an address ending in `#settings/rules`
- **THEN** the Settings Rules page is shown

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
- **THEN** the Dashboard page is shown

#### Scenario: Navigate to Recurring
- **WHEN** a user activates the Recurring entry in the sidebar
- **THEN** the Recurring page is shown, the address ends in `#recurring` and the Recurring entry is marked as current

#### Scenario: Direct link to Recurring
- **WHEN** a user opens the UI at an address ending in `#recurring`
- **THEN** the Recurring page is shown

#### Scenario: Open a transaction by link
- **WHEN** a user opens the UI at an address ending in `#transactions?open=12` and a transaction with id 12 exists
- **THEN** the Transactions page is shown with transaction 12 open in the detail panel

#### Scenario: Direct link to Investments
- **WHEN** a user opens the UI at an address ending in `#investments`
- **THEN** the Investments page is shown and the Investments entry is marked as current

#### Scenario: Unknown transaction in link
- **WHEN** the address ends in `#transactions?open=999999` and no such transaction exists
- **THEN** the Transactions page is shown with no detail panel open

#### Scenario: Navigate to Reports
- **WHEN** a user activates the Reports entry in the sidebar
- **THEN** the Reports page is shown, the address ends in `#reports` and the Reports entry is marked as current

#### Scenario: Direct link to Reports
- **WHEN** a user opens the UI at an address ending in `#reports`
- **THEN** the Reports page is shown

#### Scenario: Navigate to Account
- **WHEN** a user activates the Account entry under Settings in the sidebar
- **THEN** the Settings Account page is shown, the address ends in `#settings/account` and the Account entry is marked as current

### Requirement: Page width
No page SHALL have a maximum width: every page SHALL grow with the window, keeping the same padding at each side. Onboarding and the other first-run screens are the exception: they SHALL be shown in a centered card at most 520 pixels wide.

#### Scenario: Wide window
- **WHEN** any page is shown in a window 2400 pixels wide
- **THEN** its content fills the space beside the sidebar, less the side padding

#### Scenario: Onboarding in a wide window
- **WHEN** onboarding is shown in a window 2400 pixels wide
- **THEN** its card is 520 pixels wide and centered
