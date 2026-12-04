## 1. UI scaffold

- [x] 1.1 Create `ui/` with the Vite React TypeScript template (`npm create vite@latest ui -- --template react-ts`) and verify `ui/package.json`, `ui/src/App.tsx` and `ui/index.html` exist
- [x] 1.2 Run `npm ci && npm run build` in `ui/` and verify it succeeds and produces `ui/dist`
- [x] 1.3 Run `npm run lint` in `ui/` and verify it passes
- [x] 1.4 Add `ui/node_modules/` and `ui/dist/` to the root `.gitignore` and verify `git status` does not list them

## 2. Container images

- [x] 2.1 Add `api/Dockerfile` (python slim + uv, non-root, uvicorn on 0.0.0.0:8000) and root `.dockerignore`; verify `docker build -f api/Dockerfile .` succeeds and the image contains no `.env` or `*.db`
- [x] 2.2 Add `ui/Dockerfile` (node build stage, nginx serve stage) and `ui/.dockerignore`; verify `docker build ui` succeeds

## 3. Compose stack

- [x] 3.1 Add `docker-compose.yml` with `api` and `ui` services, `env_file: .env`, `CHEDDAR_DB_PATH=/data/cheddar.db`, a `cheddar-data` named volume, loopback-only ports, and an API health check; verify `docker compose config` is valid
- [x] 3.2 Run `docker compose up --build -d` and verify `curl http://127.0.0.1:8000/health` returns `{"status":"ok"}` and `curl http://127.0.0.1:3000` returns the UI HTML
- [x] 3.3 Verify persistence: save a transaction (or write via the API's data path), run `docker compose down` then `up`, and verify the data is still returned by `GET /transactions`
- [x] 3.4 Verify `docker compose up` without `.env` fails with a clear error

## 4. Docs

- [x] 4.1 Update `README.md` with Docker Compose run instructions, ports, `.env` requirements, importing an existing `cheddar.db`, and the `down -v` warning
- [x] 4.2 Replace the "Running the API" section of `api/API_REFERENCE.md` with Docker Compose instructions (superseded: the file is removed in group 6)
- [x] 4.3 Run `uv run pytest` and verify existing API tests still pass

## 5. Remove start_api.sh

- [x] 5.1 Delete `start_api.sh` and verify it no longer exists in the repo root
- [x] 5.2 Remove the `.api.pid` / `.api.log` entries from `.gitignore` and the `.api.pid` / `.api.log` entries from `.dockerignore`, and verify `docker compose build` still works
- [x] 5.3 Remove the `start_api.sh` and `.api.pid` references from `README.md` (the "same variables as for start_api.sh" and "stop the non-Docker API" lines) and verify `grep -rn "start_api\|api\.pid" . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=archive` finds nothing outside this change's artifacts

## 6. Remove api/API_REFERENCE.md

- [x] 6.1 Add the environment variable table (`CHEDDAR_IMAP_*`, `CHEDDAR_DB_PATH`, `CHEDDAR_API_PORT`, `CHEDDAR_UI_PORT`) and a link to the live docs (`/docs`, `/redoc`, `/openapi.json`) to `README.md`, and verify the README renders them
- [x] 6.2 Delete `api/API_REFERENCE.md`, fix the README link to it, and verify `grep -rn API_REFERENCE . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=archive` finds nothing outside this change's artifacts and `CLAUDE.md`
- [x] 6.3 With the stack running, verify `curl` returns 200 for `/docs`, `/redoc` and `/openapi.json`, and that `/openapi.json` lists `/health`, `/refresh`, `/transactions` and `/positions`
