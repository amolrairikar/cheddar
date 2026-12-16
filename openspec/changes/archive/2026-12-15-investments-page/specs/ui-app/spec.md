## MODIFIED Requirements

### Requirement: UI project scaffold
The system SHALL include a React + TypeScript frontend project in the `ui/` directory, created from the default Vite React TypeScript template, that can be built into a static bundle and run with a development server.

#### Scenario: Production build succeeds
- **WHEN** a developer installs the `ui/` dependencies and runs the build
- **THEN** the build completes without TypeScript or bundling errors and produces a static bundle

#### Scenario: Development server serves the page
- **WHEN** a developer starts the development server
- **THEN** the Investments page is served in the browser

## REMOVED Requirements

### Requirement: Default starter page
**Reason**: The Vite starter page is replaced by the Investments page, which reads the position API.
**Migration**: See the `ui-investments` capability for the page the UI now serves. Dashboard, transaction, category, rule and recurring-transaction screens remain out of scope until their own changes.
