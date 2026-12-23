# cheddar
A local first personal finance app that uses data parsed from emails to track income, expenses, and investments

# Getting Started
1. [Set up transaction alerts](docs/transaction-alerts.md) with your banks and brokerages.
2. [Set up your email inbox](docs/email-inbox-setup.md) with labels and filtering rules.

# Running the app
Requires Docker with Compose. Create a `.env` file in the repo root with an encryption key for your mail password:

```sh
grep -q '^CHEDDAR_SECRET_KEY=.' .env 2>/dev/null || printf '\nCHEDDAR_SECRET_KEY=%s\n' "$(openssl rand -base64 32 | tr '+/' '-_')" >> .env
```

Then run:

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

## First run
The UI opens on an onboarding screen that asks for your first name, your email address and password (an app password for Gmail), and the names of your pending, processed and failed mail folders. cheddar signs in and checks the folders before saving anything. You can change these later under **Settings > Account**. `POST /refresh` answers 409 until onboarding is done.

The password is stored encrypted with `CHEDDAR_SECRET_KEY`, which stays out of the database. This protects a copied database file, not a machine someone else can use: the API has no authentication. If you lose or change the key, enter the password again under Settings > Account.

### Upgrading
Mail settings are no longer read from `.env`, and existing data is not moved to the new user, so start from an empty database:

1. Add `CHEDDAR_SECRET_KEY` to `.env` and remove `CHEDDAR_IMAP_USER`, `CHEDDAR_IMAP_PASSWORD` and the `CHEDDAR_IMAP_*FOLDER` variables.
2. Run `docker compose down -v` (**this deletes the database**), then `docker compose up --build`.
3. Complete onboarding. To import old alerts again, move them from your processed folder back to the pending one.

## Environment variables
Set these in `.env` (or the shell that runs `docker compose`).

| Variable | Required | Default |
|---|---|---|
| `CHEDDAR_SECRET_KEY` | For onboarding and `/refresh` | None |
| `CHEDDAR_IMAP_HOST` | No | `imap.gmail.com` (port is always `993`) |
| `CHEDDAR_API_PORT` | No | `8000`. The host port the API is published on. |
| `CHEDDAR_UI_PORT` | No | `3000`. The host port the UI is published on. |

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
