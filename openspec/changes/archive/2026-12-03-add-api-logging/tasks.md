## 1. Logging setup

- [x] 1.1 Add `api/logging_config.py` with a `cheddar` logger and `get_logger`, with an idempotent stderr handler at INFO
- [x] 1.2 Install an idempotent `uvicorn.access` filter from `main.py` that drops `GET /health` records and passes everything else

## 2. Error and progress logs

- [x] 2.1 Log the exception with traceback in `_persist` before raising the 500
- [x] 2.2 Log the exception with traceback for `LoaderConfigError` and `LoaderError` in `/refresh`
- [x] 2.3 Log the exception with traceback in every database `except` in `routers/transactions.py` and `routers/positions.py`
- [x] 2.4 Log INFO for successful list/update/delete operations (counts, ids, changed field names only) and WARNING for 404/422 rejections in both routers
- [x] 2.5 Log refresh start, loaded/parsed/failed counts, persisted, and folder moves; log a WARNING for the 409 case

## 3. Tests

- [x] 3.1 Test that a DB write failure logs an ERROR with the cause and still returns the same 500 response
- [x] 3.2 Test DB-failure ERROR logs and success/rejection logs for each transactions and positions endpoint, and that no field values are logged
- [x] 3.3 Test loader error logging, successful refresh progress logs, and the 409 warning
- [x] 3.4 Test that the password never appears in logs
- [x] 3.5 Test the access filter drops `/health` and keeps other paths
