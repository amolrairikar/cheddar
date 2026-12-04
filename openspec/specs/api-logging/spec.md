## Purpose

Lets an operator see what the API is doing and why it fails, through log output that reaches the container logs without exposing transaction data or credentials.

## Requirements

### Requirement: Application logs reach container output
The API SHALL emit its own log records at INFO level and above to standard error, so they appear in `docker compose logs api` together with uvicorn's output.

#### Scenario: Application log line is visible
- **WHEN** the API logs an INFO record while handling a request
- **THEN** the record appears in the process's standard error output

### Requirement: Error causes are logged
When the API turns a failure into an HTTP error response, it SHALL log the underlying exception, including its traceback, at ERROR level before responding. The response body and status code SHALL be unchanged.

#### Scenario: Database save fails
- **WHEN** persisting parsed results raises a `sqlite3.Error` or `OSError` (for example "attempt to write a readonly database")
- **THEN** an ERROR record containing that exception and traceback is logged
- **AND** the response is still 500 with detail "could not save results to the database"

#### Scenario: Database fails on a transaction or position endpoint
- **WHEN** `GET /transactions`, `PATCH /transactions/{id}`, `DELETE /transactions` or `GET /positions` hits a `sqlite3.Error` or `OSError`
- **THEN** an ERROR record with the exception and traceback is logged
- **AND** the response status and detail are unchanged

#### Scenario: Mail loader fails
- **WHEN** a refresh fails with a `LoaderConfigError` or `LoaderError`
- **THEN** an ERROR record with the exception and traceback is logged
- **AND** the response status and detail are unchanged

### Requirement: Refresh progress is logged
The API SHALL log the main steps of each refresh at INFO level: refresh started, the number of emails loaded, parsed and failed, results persisted, and emails moved to the processed and failed folders. A refresh rejected because another is running SHALL be logged at WARNING level.

#### Scenario: Successful refresh
- **WHEN** a refresh completes
- **THEN** INFO records report the start, the loaded/parsed/failed counts, the persist step and the folder moves

#### Scenario: Concurrent refresh rejected
- **WHEN** a refresh is requested while another is in progress
- **THEN** a WARNING record is logged and the response is 409

### Requirement: Endpoint operations are logged
Every endpoint SHALL log an INFO record when an operation succeeds: transactions listed (result count), a transaction updated (id), transactions deleted (count), positions listed (result count). Requests rejected with 404 or 422 by endpoint logic SHALL be logged at WARNING level with the reason. Records SHALL NOT include merchant names, amounts or other transaction field values.

#### Scenario: Transactions listed
- **WHEN** `GET /transactions` succeeds
- **THEN** an INFO record states how many transactions were returned

#### Scenario: Transaction updated
- **WHEN** `PATCH /transactions/{id}` succeeds
- **THEN** an INFO record names the transaction id and the fields changed, without their values

#### Scenario: Transactions deleted
- **WHEN** `DELETE /transactions` succeeds
- **THEN** an INFO record states how many transactions were deleted

#### Scenario: Positions listed
- **WHEN** `GET /positions` succeeds
- **THEN** an INFO record states how many positions were returned

#### Scenario: Request rejected
- **WHEN** `PATCH /transactions/{id}` targets a missing transaction, or a date range has start after end
- **THEN** a WARNING record with the reason is logged and the response is unchanged

### Requirement: Logs exclude sensitive content
Log records SHALL NOT contain email bodies, the mail account password, or other credentials.

#### Scenario: Credentials not logged
- **WHEN** a refresh fails to connect to the mail server
- **THEN** no log record contains the configured password

### Requirement: Health checks are not access-logged
The API SHALL NOT write uvicorn access-log lines for `GET /health`. Other requests SHALL still be access-logged.

#### Scenario: Health probe is silent
- **WHEN** `GET /health` is requested
- **THEN** no access-log line is written for it

#### Scenario: Other requests still logged
- **WHEN** `GET /transactions` is requested
- **THEN** an access-log line is written
