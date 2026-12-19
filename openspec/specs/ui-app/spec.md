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
- **THEN** the Investments page is served in the browser

#### Scenario: Component library available
- **WHEN** a developer adds a component with the shadcn CLI
- **THEN** it is generated under `ui/src/components/ui/` and builds without further configuration

#### Scenario: Typeface served locally
- **WHEN** the page loads
- **THEN** text renders in Geist and the page makes no request to a third-party font host
