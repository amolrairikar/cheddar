## Why

The API container's logs show only uvicorn access lines. When `POST /refresh` failed with "could not save results to the database", the real cause (a read-only SQLite file) was swallowed by `_persist` and never logged, so diagnosing it required reproducing the failure by hand. `/health` probes every 10s also drown out the useful lines.

## What Changes

- Configure application logging so the API's own log records appear in container output (stderr) alongside uvicorn's.
- Log the underlying cause, with traceback, of every error the API converts to an HTTP error response, across all endpoints: `/refresh` (database save, mail loader errors), `GET /transactions`, `PATCH /transactions/{id}`, `DELETE /transactions`, and `GET /positions` (database failures).
- Log an INFO record for each transaction/position operation (listed, updated, deleted) with counts or ids, and a WARNING when a request is rejected (404 or 422).
- Log key `/refresh` pipeline steps: start, emails loaded, parsed/failed counts, results persisted, emails moved, and refresh rejected because one is in progress.
- Exclude `/health` requests from the access log.
- Response bodies and status codes are unchanged.

## Capabilities

### New Capabilities
- `api-logging`: what the API writes to its log: error causes, refresh progress, and access-log filtering.

### Modified Capabilities

## Impact

- `api/main.py` (logging setup, `_persist`, `/refresh`), `api/routers/transactions.py`, `api/routers/positions.py`, a new shared logging module; tests for logging.
- No API contract, dependency, or schema changes. `docker-compose.yml` unchanged.
- Logs must not contain email bodies, credentials, or the IMAP password.
