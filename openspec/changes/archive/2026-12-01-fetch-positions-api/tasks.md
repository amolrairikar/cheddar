## 1. Database query

- [x] 1.1 Add `list_positions` to `api/db.py`: latest snapshot per account with no dates, inclusive UTC-day range over all snapshots with `start_date`/`end_date`, ordered by account, snapshot date, ticker. Verify with new tests in `tests/db/test_db.py` covering per-account latest, a dropped ticker, same-day snapshots, inclusive bounds, a single bound, ordering and an empty table.

## 2. Endpoint

- [x] 2.1 Add `PositionListResponse` to `api/schemas.py`, reusing `PositionOut`, and verify decimal strings keep their stored precision in a response test.
- [x] 2.2 Create `api/routers/positions.py` with `GET /positions`, reusing the date validation from the transactions router, the reversed-range 422 and the 500 `could not read positions from the database`; include the router in `api/main.py`. Verify with tests in `tests/api/test_main.py`: response shape, default versus date range, empty database, invalid dates, reversed range, database failure, `PATCH`/`DELETE /positions` returning 405, and `/refresh` followed by `GET /positions`.

## 3. Documentation and checks

- [x] 3.1 Update `api/API_REFERENCE.md`: add the endpoint to the table and a `GET /positions` section (parameters, rules, sample requests, response fields, errors), and remove the sentence saying no endpoint lists positions. Verify the text matches the implemented behavior.
- [x] 3.2 Run the full `pytest` suite and pre-commit lint, and run `openspec validate fetch-positions-api`; verify all pass.
