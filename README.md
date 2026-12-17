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

This also runs hot reload for the API and UI (via the auto-loaded `docker-compose.override.yml`). A rebuild (`--build`) is only needed when `pyproject.toml`, `uv.lock`, `package.json`, or `package-lock.json` change. To switch an already-running stack to hot reload, run `docker compose up -d --build`; `docker compose restart` does **not** pick up config changes.

For a production-like run with the code baked into the images:

```sh
docker compose -f docker-compose.yml up -d --build
```

| Service | URL |
|---|---|
| API | http://127.0.0.1:8000 (`/docs` for Swagger UI) |
| UI | http://127.0.0.1:3000 |

- The database lives in the `cheddar-data` Docker volume (`/data/cheddar.db` in the container), so it survives `docker compose down` and rebuilds. `docker compose down -v` **deletes it**.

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
