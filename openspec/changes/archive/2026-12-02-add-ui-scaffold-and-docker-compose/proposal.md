## Why

cheddar has a working API but no UI. A dashboard and transaction-management UI is the next milestone, and it needs a frontend project to build in. Running the API and UI as separate local processes is also brittle, so containerizing both lets one command start the whole app.

## What Changes

- Add a `ui/` project: React + TypeScript on Vite, using the default Vite "Hello World" scaffold with no app features yet.
- Add a Dockerfile for the API (FastAPI served by uvicorn) that reads its configuration from environment variables and stores the SQLite database on a mounted volume.
- Add a Dockerfile for the UI that serves the built static bundle.
- Add a `docker-compose.yml` at the repo root that runs the API and the UI together, passes `.env` to the API, and persists the SQLite database in a named volume.
- Add `.dockerignore` files and update `README.md` with how to run the stack.
- Make Docker Compose the only documented way to run the API. **BREAKING:** remove `start_api.sh` and its `.api.pid` / `.api.log` handling; `CHEDDAR_API_HOST` is no longer documented. The README documents `docker compose up --build` instead, including the environment variable table.
- Make the published host ports configurable with `CHEDDAR_API_PORT` (default 8000) and `CHEDDAR_UI_PORT` (default 3000).
- **BREAKING:** remove the hand-written `api/API_REFERENCE.md`. The API's generated live docs (`/docs`, `/redoc`, `/openapi.json`) are the API reference.
- No API endpoint, request or response changes.

## Capabilities

### New Capabilities
- `ui-app`: The `ui/` React + TypeScript (Vite) frontend project and the default scaffold page it serves.
- `container-deployment`: Docker images for the API and the UI, and a Docker Compose stack that runs them together with persisted data and `.env`-based configuration.

### Modified Capabilities

None. Existing API behavior is unchanged.

## Impact

- New: `ui/`, `api/Dockerfile`, `ui/Dockerfile`, `docker-compose.yml`, `.dockerignore` files.
- Modified: `README.md` (Docker instructions, environment variables, link to the live docs), `.gitignore` (add `ui/node_modules`, `ui/dist`; remove `.api.pid`, `.api.log`).
- Removed: `start_api.sh`, `api/API_REFERENCE.md`.
- Dependencies: Node + npm (Vite, React, TypeScript) for the UI; Docker and Docker Compose to run the stack.
- Anyone running the API with `start_api.sh` must switch to `docker compose up --build`, or run `uvicorn` directly.
- The API has no CORS configuration. The scaffold page makes no API calls, so none is needed now; it is deferred to the first UI feature change.
