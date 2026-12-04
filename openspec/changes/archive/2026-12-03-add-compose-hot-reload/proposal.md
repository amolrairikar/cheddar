## Why

`docker-compose.override.yml` is loaded automatically by `docker compose up`, so the default stack now runs the API and UI in a development mode with hot reload. The `container-deployment` spec still says the UI image serves a static bundle and that `docker compose up` runs the production-style stack, so it no longer matches observable behavior.

## What Changes

- The override file (already implemented) mounts `./api` and runs uvicorn with `--reload`, and builds the UI from a `dev` stage in `ui/Dockerfile` that runs the Vite dev server with `./ui` mounted. Host ports and loopback binding are unchanged.
- Spec the production-like path: `docker compose -f docker-compose.yml` skips the override and serves the static nginx build.
- Scope the "UI container image" requirement to the production build and the "Compose stack" requirement to say the default run includes the dev override.
- Spec-only: no code changes are needed beyond the existing override and Dockerfile.

## Capabilities

### New Capabilities

### Modified Capabilities
- `container-deployment`: modifies "UI container image" and "Compose stack"; adds "Hot reload in development".

## Impact

- `openspec/specs/container-deployment/spec.md` (via the delta spec).
- Already in place: `docker-compose.override.yml`, `ui/Dockerfile`, README "Hot reload" section.
