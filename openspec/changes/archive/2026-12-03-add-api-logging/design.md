## Context

`api/main.py` is a FastAPI app run by uvicorn (see `api/Dockerfile`). uvicorn configures only its own loggers (`uvicorn`, `uvicorn.error`, `uvicorn.access`); application loggers have no handler, so INFO records are dropped. `_persist` and the `/refresh` handlers convert exceptions to `HTTPException` with `from exc`, but nothing logs the cause. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Application logs visible in container stderr with no change to how the container is started.
- Cause and traceback logged wherever an exception becomes an HTTP error.

**Non-Goals:**
- Structured/JSON logging, log files, rotation, or configurable levels.
- Request-ID/correlation logging.
- Changes to `email_parser` internals.

## Decisions

- **Stdlib `logging` via a shared `api/logging_config.py`** exposing `get_logger(name)` (children of the `cheddar` logger) so `main.py` and both routers log consistently. The `cheddar` logger is configured at import with a `StreamHandler` (stderr) and an INFO level, only if it has no handlers yet, so reloads and tests don't duplicate handlers. Alternative: `logging.basicConfig` on the root logger. Rejected because it also raises the verbosity of third-party libraries (imaplib-related, etc.) and uvicorn already owns the root-adjacent loggers.
- **`logger.exception(...)` at the point each exception is converted**: `_persist`, the two `/refresh` except blocks, and every `except (sqlite3.Error, OSError)` in `routers/transactions.py` and `routers/positions.py`. This records the traceback once and leaves the response unchanged.
- **Per-endpoint INFO/WARNING records in the routers** log counts and ids only (and changed field names for PATCH, never values), so no financial data enters logs.
- **Progress logs from the `/refresh` handler**, using counts from `LoadResult` (`len(loaded.parsed)`, `len(loaded.failed)`) and messages moved. Log counts only, never email content, subjects or credentials.
- **Silence `/health` with a `logging.Filter` on `uvicorn.access`**, dropping records whose request path is `/health`. Alternative: a uvicorn `--no-access-log` flag, rejected as it would hide every request. The filter is installed at import in `main.py`, so it works regardless of the CMD.

## Risks / Trade-offs

- [Tracebacks could include sensitive values] → Log only exception tracebacks and counts, never message bodies; `ImapConfig` is not logged. A test asserts the password does not appear.
- [Filter relies on uvicorn's access record args layout (`(client, method, path, version, status)`)] → Match defensively (check the args tuple length) and let unmatched records through.
- [Duplicate handlers under reload/tests] → Guard handler and filter installation for idempotence.
