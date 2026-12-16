# cheddar
A local first personal finance app that uses data parsed from emails to track income, expenses, and investments

# Getting Started
1. [Set up transaction alerts](docs/transaction-alerts.md) with your banks and brokerages.
2. [Set up your email inbox](docs/email-inbox-setup.md) with labels and filtering rules.

# Running the app
Requires Docker with Compose. Create a `.env` file in the repo root with at least `CHEDDAR_IMAP_USER` and `CHEDDAR_IMAP_PASSWORD`, then run:

```sh
docker compose up --build
```

| Service | URL |
|---|---|
| API | http://127.0.0.1:8000 (`/docs` for Swagger UI) |
| UI | http://127.0.0.1:3000 |

- Ports are published on the loopback interface only, because the API has no authentication. Set `CHEDDAR_API_PORT` / `CHEDDAR_UI_PORT` in `.env` or your shell to change the host ports.
- The database lives in the `cheddar-data` Docker volume (`/data/cheddar.db` in the container), so it survives `docker compose down` and rebuilds. `docker compose down -v` **deletes it**.
- If port 8000 or 3000 is already in use, stop the process using it or set `CHEDDAR_API_PORT` / `CHEDDAR_UI_PORT`.

## Hot reload (API and UI)
`docker-compose.override.yml` is loaded automatically, so the commands above run both services in development mode:

- **API:** `./api` is mounted into the container and uvicorn runs with `--reload`. A rebuild (`--build`) is only needed when `pyproject.toml` or `uv.lock` change.
- **UI:** `./ui` is mounted into the container and the Vite dev server runs with hot module reload, still at http://127.0.0.1:3000. A rebuild is only needed when `package.json` or `package-lock.json` change.

- **Switching a running stack to hot reload:** run `docker compose up -d --build` (the UI needs `--build` to get its dev image). Compose recreates the `api` and `ui` containers with the new config; the database volume is kept. `docker compose restart` does **not** pick up config changes.
- **Without hot reload** (production-like, runs the code baked into the image):

  ```sh
  docker compose -f docker-compose.yml up -d --build
  ```

  Skipping the override this way means code changes need another `--build` to take effect, and the UI is served as a static nginx build.
- You can also run the UI outside Docker with `npm run dev` (see [UI development](#ui-development)).

## Environment variables
Set these in `.env` (or the shell that runs `docker compose`).

| Variable | Required | Default |
|---|---|---|
| `CHEDDAR_IMAP_USER` | For `/refresh` | None |
| `CHEDDAR_IMAP_PASSWORD` | For `/refresh` | None |
| `CHEDDAR_IMAP_HOST` | No | `imap.gmail.com` (port is always `993`) |
| `CHEDDAR_IMAP_FOLDER` | No | `transactions-pending` |
| `CHEDDAR_IMAP_PROCESSED_FOLDER` | No | `transactions-processed` |
| `CHEDDAR_IMAP_FAILED_FOLDER` | No | `transactions-failed` |
| `CHEDDAR_DB_PATH` | No | `/data/cheddar.db` in Docker (set by Compose) |
| `CHEDDAR_API_PORT` | No | `8000`. The host port the API is published on. |
| `CHEDDAR_UI_PORT` | No | `3000`. The host port the UI is published on. |

## API documentation
The running API serves its own reference: interactive docs at http://127.0.0.1:8000/docs, [ReDoc](http://127.0.0.1:8000/redoc) at `/redoc`, and the OpenAPI schema at `/openapi.json`.

## UI development
The UI is a React + TypeScript app built with Vite in `ui/`. Run it without Docker with `cd ui && npm install && npm run dev`.

# Supported Email Apps
Any email providers that takes a username/password over IMAP. These include:
- GMail
- Yahoo/AOL
- iCloud
- Fastmail
- Zoho


# Supported Bank/Brokerage Email Formats
## Banks
- American Express
- Capital One
- Chase
- Venmo

*NOTE: Chase also supports transactions to/from a checking account

## Brokerages
- Fidelity

## Requesting a new parser
Want support for a bank or brokerage that isn't listed? [Fill out the new parser issue template](https://github.com/amolrairikar/cheddar/issues/new?template=new-parser.md) with a redacted sample of the email.
