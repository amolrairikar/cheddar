## Why

`POST /refresh` saves investment positions from Fidelity emails to the database, but no endpoint reads them back. A client can't see current holdings or how they changed over time.

## What Changes

- Add a read-only `GET /positions` endpoint. There is no way to edit or delete positions through the API.
- By default it returns each account's latest snapshot: all positions at that account's newest snapshot date.
- Optional `start_date` and `end_date` query parameters return every stored snapshot within the date range instead, for auditing history.
- Invalid dates, or a start date after the end date, respond 422. A database failure responds 500.

## Capabilities

### New Capabilities

- `position-api`: the `GET /positions` endpoint, its latest-snapshot default, date-range history and errors.

### Modified Capabilities

None. Positions are already stored as described by `persistence`.

## Impact

- Code: `api/db.py`, `api/schemas.py`, `api/main.py`, new `api/routers/positions.py`.
- Docs: `api/API_REFERENCE.md`.
- Data: no schema change.
- API: additive and backward compatible. No new dependencies.
