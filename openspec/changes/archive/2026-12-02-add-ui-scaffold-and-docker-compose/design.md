## Context

The API is FastAPI run via `uvicorn main:app --app-dir api` (Python >=3.14, dependencies locked in `uv.lock`). It reads `CHEDDAR_*` environment variables, including `CHEDDAR_DB_PATH` (default `./cheddar.db`). It is currently started with `start_api.sh`, which this change removes. There is no UI project and no container setup. The API has no authentication and no CORS configuration. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- `docker compose up --build` runs API and UI with no host toolchain beyond Docker.
- Database and secrets live outside the images.
- The UI scaffold is the stock Vite React TypeScript template so later changes start from a known baseline.

**Non-Goals:**
- Production deployment, TLS, authentication, or public exposure.
- Hot-reload development containers (developers who want hot reload run `npm run dev` and `uvicorn` locally).
- CORS or reverse-proxying `/api` to the backend; deferred to the first UI feature that calls the API.
- CI image builds or publishing images.

## Decisions

- **UI scaffold:** `npm create vite@latest ui -- --template react-ts`. It is the stock template, as requested. Alternative: hand-written minimal setup; rejected as more error-prone for no benefit.
- **API image:** `python:3.14-slim`, with `uv` copied in from the official `ghcr.io/astral-sh/uv` image and `uv sync --frozen --no-dev` run before the source is copied, so dependency layers cache. This reuses `uv.lock` so versions match local runs. Alternative: `pip install .`; rejected because it ignores the lockfile. Runs as a non-root user; command is `uvicorn main:app --app-dir api --host 0.0.0.0 --port 8000`.
- **UI image:** multi-stage build. A `node` stage runs `npm ci && npm run build`, and an `nginx:alpine` stage serves `dist/`. Alternative: serve `vite preview`; rejected because it is not meant for serving. nginx also gives a natural place to add an `/api` proxy later.
- **Compose layout:** `docker-compose.yml` at the root with services `api` and `ui`. The API uses `env_file: .env` (compose fails if the file is missing, which satisfies the missing-`.env` requirement) and sets `CHEDDAR_DB_PATH=/data/cheddar.db`. A named volume `cheddar-data` is mounted at `/data`. Alternative: bind-mount `./cheddar.db`; rejected because the file would be created as a root-owned directory if missing and couples the container to host paths. The existing local `cheddar.db` is not migrated automatically (see Migration Plan).
- **Ports:** `127.0.0.1:8000:8000` for the API and `127.0.0.1:3000:80` for the UI. Loopback-only publishing is needed because the API has no authentication.
- **Dockerfile locations:** `api/Dockerfile` needs the repo root as build context (for `pyproject.toml` and `uv.lock`), so Compose sets `context: .` with `dockerfile: api/Dockerfile`. `ui/Dockerfile` uses `context: ui`. `.dockerignore` files exclude `.env`, `*.db`, `.venv`, `node_modules`, `.git`, tests and `openspec`.
- **Configurable host ports:** Compose publishes `127.0.0.1:${CHEDDAR_API_PORT:-8000}:8000` and `127.0.0.1:${CHEDDAR_UI_PORT:-3000}:80`. This avoids clashes with other local services and reuses the existing `CHEDDAR_API_PORT` name. `CHEDDAR_API_HOST` is dropped from the docs, because the container always listens on `0.0.0.0` and the host binding is fixed to loopback in Compose.
- **Remove `start_api.sh`:** Compose replaces it as the single documented way to run the API, so the script and its `.api.pid` / `.api.log` files are deleted instead of kept as a second path to maintain. Alternative: keep it for non-Docker runs; rejected because the two paths would drift.
- **Remove `api/API_REFERENCE.md`:** FastAPI already generates `/docs`, `/redoc` and `/openapi.json` from the code, so a hand-written copy can only drift. The environment variable table and run instructions move to the README. Alternative: keep the file; rejected because it duplicates the live docs and `CLAUDE.md` currently requires hand-updating it on every API change.
- **Health checks:** the API service gets a Compose `healthcheck` on `/health` (using Python's stdlib, since slim has no curl); the UI waits with `depends_on: condition: service_healthy`.

## Risks / Trade-offs

- [Python 3.14 image availability or slow builds] -> Pin to the `python:3.14-slim` tag; if unavailable, adjust the tag in the Dockerfile only.
- [Existing `cheddar.db` data not visible in Docker] -> Document a one-time copy into the volume in the README.
- [Named volume is deleted by `docker compose down -v`] -> Document it in the README.
- [The generated docs may describe less than the hand-written reference did, such as error message strings and the filtering rules] -> Add `description` / `responses` metadata to the routes in a later change if that detail matters. The old file stays in git history.
- [Browser calls from the UI origin to the API will need CORS or a proxy] -> Out of scope here; the scaffold makes no API calls. Revisit in the first feature change.

## Migration Plan

1. Create `.env` as before and run `docker compose up --build`.
2. Optionally import an existing database: `docker compose cp ./cheddar.db api:/data/cheddar.db`, then restart the `api` service.
3. Rollback: `docker compose down` and check out the previous commit, which still has `start_api.sh`.
