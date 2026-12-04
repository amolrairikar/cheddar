## MODIFIED Requirements

### Requirement: UI container image
The system SHALL provide a Docker image that builds the UI and serves the static bundle over HTTP. This is the image used by the production-like configuration (`docker-compose.yml` without the development override).

#### Scenario: UI image serves the page
- **WHEN** the UI container is started from `docker-compose.yml` alone
- **THEN** a request to its published port returns the UI's HTML page with status 200

### Requirement: Compose stack
The system SHALL provide a Docker Compose configuration at the repository root that builds and runs the API and the UI together with `docker compose up`. A plain `docker compose up` SHALL include the development override (see "Hot reload in development"). The published ports SHALL be bound to the loopback interface only, because the API has no authentication.

#### Scenario: One command starts the app
- **WHEN** a user runs `docker compose up --build` with a valid `.env`
- **THEN** both services start, the API responds on `http://127.0.0.1:8000/health` and the UI is reachable on its published loopback port

#### Scenario: Ports not exposed to the network
- **WHEN** the stack is running, with or without the development override
- **THEN** the API and UI ports are not reachable on the host's non-loopback addresses

## ADDED Requirements

### Requirement: Hot reload in development
The repository SHALL provide a Compose override, loaded automatically by `docker compose up`, that runs both services with hot reload: the API with its source directory mounted and the server reloading on change, and the UI as a development server with its source directory mounted. The override SHALL keep the same host ports and loopback binding, and SHALL NOT change the database volume. Running `docker compose -f docker-compose.yml` SHALL skip the override and run the production-like images with no source mounts. The README SHALL document both modes and that switching a running stack requires `docker compose up -d --build`.

#### Scenario: API code change is picked up
- **WHEN** the stack is running with the override and a file under `api/` is edited
- **THEN** the API reloads and serves the new code without rebuilding the image

#### Scenario: UI code change is picked up
- **WHEN** the stack is running with the override and a file under `ui/src` is edited
- **THEN** the UI served on its published port reflects the change without rebuilding the image

#### Scenario: Production-like run without the override
- **WHEN** a user runs `docker compose -f docker-compose.yml up --build`
- **THEN** the API runs without a reloader or source mount and the UI is served as the static bundle

#### Scenario: Switching a running stack
- **WHEN** a stack started without the override is followed by `docker compose up -d --build`
- **THEN** the `api` and `ui` containers are recreated in development mode and the database volume is kept
