## Purpose

Provides the cheddar web frontend project that later changes build the dashboard and transaction management screens on. This capability covers the project scaffold and the page it serves.

## ADDED Requirements

### Requirement: UI project scaffold
The system SHALL include a React + TypeScript frontend project in the `ui/` directory, created from the default Vite React TypeScript template, that can be built into a static bundle and run with a development server.

#### Scenario: Production build succeeds
- **WHEN** a developer installs the `ui/` dependencies and runs the build
- **THEN** the build completes without TypeScript or bundling errors and produces a static bundle

#### Scenario: Development server serves the page
- **WHEN** a developer starts the development server
- **THEN** the default Vite starter page is served in the browser

### Requirement: Default starter page
The UI SHALL serve the default Vite starter ("Hello World") page and SHALL NOT include dashboard, transaction, category, rule or recurring-transaction features, and SHALL NOT call the API.

#### Scenario: Starter page renders
- **WHEN** a user opens the UI in a browser
- **THEN** the default Vite + React starter page renders without console errors

#### Scenario: No API calls
- **WHEN** a user opens the UI in a browser
- **THEN** the page makes no requests to the cheddar API
