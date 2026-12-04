## Purpose

Lets a user build and run the whole cheddar app, API and UI, with Docker Compose in one command, while keeping the database and credentials outside the images.

## Requirements

### Requirement: API container image
The system SHALL provide a Docker image for the API that runs the FastAPI service, listens on all container interfaces so published ports are reachable, and reads its configuration from environment variables. The image SHALL NOT contain `.env`, the SQLite database or mail credentials.

#### Scenario: API image serves requests
- **WHEN** the API container is started
- **THEN** `GET /health` on its published port responds 200 with `{"status": "ok"}`

#### Scenario: Secrets are not baked into the image
- **WHEN** the API image is built
- **THEN** the image contains no `.env` file and no `*.db` file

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

### Requirement: API configuration from .env
The Compose stack SHALL pass the variables in the repository's `.env` file to the API container, so the mail settings in `.env` are available to the API.

#### Scenario: Mail credentials reach the API
- **WHEN** `.env` defines `CHEDDAR_IMAP_USER` and `CHEDDAR_IMAP_PASSWORD` and the stack is running
- **THEN** `POST /refresh` uses those credentials to connect to the mailbox

#### Scenario: Missing .env
- **WHEN** the stack is started without a `.env` file
- **THEN** the stack fails to start with a clear error and does not start the API without configuration

### Requirement: Configurable host ports
The Compose stack SHALL publish the API on host port 8000 and the UI on host port 3000 by default, and SHALL let the user change the host ports with `CHEDDAR_API_PORT` and `CHEDDAR_UI_PORT`. The ports SHALL stay bound to the loopback interface.

#### Scenario: Default ports
- **WHEN** the stack is started without `CHEDDAR_API_PORT` or `CHEDDAR_UI_PORT` set
- **THEN** the API is reachable on `127.0.0.1:8000` and the UI on `127.0.0.1:3000`

#### Scenario: Overridden API port
- **WHEN** the stack is started with `CHEDDAR_API_PORT=8001`
- **THEN** the API is reachable on `127.0.0.1:8001` and not on port 8000

### Requirement: Compose is the supported way to run the API
The repository SHALL document `docker compose up --build` as the way to run the API, and SHALL NOT include a separate script for running the API outside Docker.

#### Scenario: No start script
- **WHEN** a user looks at the repository root
- **THEN** there is no `start_api.sh`, and the README describes running the API with Docker Compose

### Requirement: Live API documentation
The running API SHALL serve its generated interactive documentation at `/docs` and `/redoc` and its OpenAPI schema at `/openapi.json`, and these SHALL be the API reference. The repository SHALL NOT keep a separate hand-written API reference file, and the README SHALL point to the live documentation.

#### Scenario: Live docs are served
- **WHEN** the stack is running and a user opens `http://127.0.0.1:8000/docs`
- **THEN** the interactive API documentation lists the API's endpoints

#### Scenario: No hand-written reference
- **WHEN** a user looks at the `api/` directory
- **THEN** there is no `API_REFERENCE.md`, and the README links to the live documentation

### Requirement: Persistent database
The Compose stack SHALL store the SQLite database on a persistent volume, so transactions and positions survive container restarts, recreation and image rebuilds.

#### Scenario: Data survives recreation
- **WHEN** transactions have been saved, then the containers are removed and recreated with `docker compose down` followed by `docker compose up`
- **THEN** `GET /transactions` still returns the saved transactions

#### Scenario: Data removed only with the volume
- **WHEN** a user runs `docker compose down -v`
- **THEN** the database volume is deleted and the next start begins with an empty database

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
