## Purpose

Provides the cheddar web frontend project that later changes build the dashboard and transaction management screens on. This capability covers the project scaffold; the pages it serves are specified in their own capabilities.

## Requirements

### Requirement: UI project scaffold
The system SHALL include a React + TypeScript frontend project in the `ui/` directory, created from the default Vite React TypeScript template, that can be built into a static bundle and run with a development server.

#### Scenario: Production build succeeds
- **WHEN** a developer installs the `ui/` dependencies and runs the build
- **THEN** the build completes without TypeScript or bundling errors and produces a static bundle

#### Scenario: Development server serves the page
- **WHEN** a developer starts the development server
- **THEN** the Investments page is served in the browser
