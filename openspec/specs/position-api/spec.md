## Purpose

Lets a client read the investment positions saved by refreshes, either as current holdings or as stored history, without being able to change them.

## Requirements

### Requirement: List positions endpoint
The system SHALL provide a `GET /positions` endpoint that responds 200 with a JSON body containing a `positions` list. Each item SHALL contain the position's `ticker`, `quantity`, `price`, `value`, `account`, `account_type` and `snapshot_date`. `quantity`, `price` and `value` SHALL be decimal strings with the precision they were stored with. Items SHALL be ordered by `account`, then `snapshot_date` (oldest first), then `ticker`. The endpoint SHALL NOT require authentication. The system SHALL NOT provide any endpoint that edits or deletes positions.

#### Scenario: Positions listed
- **WHEN** the database holds two positions in one snapshot and a client sends `GET /positions`
- **THEN** the system responds 200 and `positions` holds both, each with all seven fields

#### Scenario: Decimal precision preserved
- **WHEN** a position with quantity `10.5000` is stored
- **THEN** its item shows `quantity` `"10.5000"`

#### Scenario: Empty database
- **WHEN** no positions are stored and a client sends `GET /positions`
- **THEN** the system responds 200 with an empty `positions` list

#### Scenario: Ordering
- **WHEN** positions exist for several accounts, dates and tickers
- **THEN** they are listed by account, then snapshot date, then ticker

#### Scenario: Positions cannot be changed
- **WHEN** a client sends `PATCH /positions` or `DELETE /positions`
- **THEN** the system responds 405 and no position is changed

### Requirement: Latest snapshot by default
When neither `start_date` nor `end_date` is given, the system SHALL list only the positions in each account's newest snapshot, meaning every position of that account whose `snapshot_date` equals the account's greatest stored `snapshot_date`. The newest snapshot SHALL be chosen separately for each account. A ticker that appears in an account's older snapshots but not its newest SHALL NOT be listed.

#### Scenario: Newest snapshot only
- **WHEN** account `Fidelity 1234` has `VTI` and `VXUS` at an earlier date and `VTI` at a later date
- **THEN** only `VTI` at the later date is listed for that account

#### Scenario: Accounts have different latest dates
- **WHEN** account `A` last has a snapshot on 2026-11-20 and account `B` last has one on 2026-11-25
- **THEN** the positions of both accounts' own newest snapshots are listed

#### Scenario: Same day, different times
- **WHEN** an account has snapshots at `2026-11-20T14:00:00+00:00` and `2026-11-20T21:00:00+00:00`
- **THEN** only the positions of the `21:00` snapshot are listed

### Requirement: Snapshot history by date range
`GET /positions` SHALL accept the optional query parameters `start_date` and `end_date`, which are `YYYY-MM-DD` dates and either of which MAY be given alone. When at least one is given, the system SHALL list every stored position, from all snapshots and not only the newest, whose `snapshot_date` falls on a UTC day that is on or after `start_date` and on or before `end_date`, where a missing bound is unlimited.

#### Scenario: Range is inclusive
- **WHEN** a client sends `start_date=2026-11-01&end_date=2026-11-30`
- **THEN** positions with snapshot dates from the start of 1 November to the end of 30 November UTC are listed, from every snapshot in that range, and others are not

#### Scenario: Start date only
- **WHEN** a client sends `start_date=2026-11-15`
- **THEN** every position snapshotted on or after 15 November UTC is listed

#### Scenario: End date only
- **WHEN** a client sends `end_date=2026-11-15`
- **THEN** every position snapshotted on or before 15 November UTC is listed

#### Scenario: Nothing in range
- **WHEN** no position was snapshotted within the range
- **THEN** the system responds 200 with an empty `positions` list

### Requirement: Invalid position filters and failures
The system SHALL respond 422 to `GET /positions` when `start_date` or `end_date` is not a valid `YYYY-MM-DD` date. When `start_date` is after `end_date`, it SHALL respond 422 with `detail` `start_date must not be after end_date`. It SHALL respond 500 with `detail` `could not read positions from the database` when the database cannot be read.

#### Scenario: Invalid date
- **WHEN** a client sends `start_date=yesterday`
- **THEN** the system responds 422

#### Scenario: Reversed range
- **WHEN** a client sends `start_date=2026-11-02&end_date=2026-11-01`
- **THEN** the system responds 422 with `detail` `start_date must not be after end_date`

#### Scenario: Database failure
- **WHEN** the database cannot be opened and a client sends `GET /positions`
- **THEN** the system responds 500 with `detail` `could not read positions from the database`

### Requirement: Cross-origin reads from local pages
The system SHALL let a browser page served from a loopback origin (`localhost` or `127.0.0.1`, on any port) read the API's `GET` endpoints, by answering with the matching CORS allow headers. The system SHALL NOT allow cross-origin requests that use any method other than `GET`, `HEAD` or `OPTIONS`, and SHALL NOT allow other origins.

#### Scenario: Loopback origin allowed
- **WHEN** a request to `GET /positions` carries `Origin: http://127.0.0.1:3000`
- **THEN** the response carries `Access-Control-Allow-Origin: http://127.0.0.1:3000`

#### Scenario: Other origin not allowed
- **WHEN** a request to `GET /positions` carries `Origin: https://example.com`
- **THEN** the response carries no `Access-Control-Allow-Origin` header

#### Scenario: Writes not allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `DELETE`
- **THEN** the response does not list `DELETE` as an allowed method
