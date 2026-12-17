## Why

The database location is exposed as a user setting, `CHEDDAR_DB_PATH`, although there is no need to choose it. The database should always be `cheddar.db`.

## What Changes

- **BREAKING**: `CHEDDAR_DB_PATH` is removed. If it is still set, it is ignored.
- The database is always `cheddar.db` in the API's working directory.
- In Docker the database stays at `/data/cheddar.db` on the `cheddar-data` volume, so existing data is kept.
- The `CHEDDAR_DB_PATH` row is removed from the README.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `persistence`: the database location is no longer configurable.

## Impact

`api/db.py`, `api/main.py`, `api/routers/`, `api/Dockerfile`, both Compose files, `README.md`, and the database and API tests.
