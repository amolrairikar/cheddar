## Purpose

Lets a client read the investment positions saved by refreshes, either as current holdings or as stored history, without being able to change them.

## Requirements

### Requirement: List positions endpoint
The system SHALL provide a `GET /positions` endpoint that responds 200 with a JSON body containing a `positions` list. Each item SHALL contain the position's `ticker`, `quantity`, `price`, `value`, `account`, `account_type`, `account_friendly_name` and `snapshot_date`. `account_friendly_name` SHALL be the friendly name set for the position's account, or `null` when none is set. `quantity`, `price` and `value` SHALL be decimal strings with the precision they were stored with. Items SHALL be ordered by `account`, then `snapshot_date` (oldest first), then `ticker`. The endpoint SHALL NOT require authentication. The system SHALL NOT provide any endpoint that edits or deletes positions; the only endpoint that changes account data is the one that sets an account's friendly name.

#### Scenario: Positions listed
- **WHEN** the database holds two positions in one snapshot and a client sends `GET /positions`
- **THEN** the system responds 200 and `positions` holds both, each with all eight fields

#### Scenario: Friendly name included
- **WHEN** account `Fidelity 1234` has the friendly name `Roth IRA` and a client sends `GET /positions`
- **THEN** every listed position of that account has `account_friendly_name` `Roth IRA`

#### Scenario: No friendly name
- **WHEN** an account has no friendly name
- **THEN** its positions have `account_friendly_name` `null`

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
The system SHALL let a browser page served from a loopback origin (`localhost` or `127.0.0.1`, on any port) read the API's `GET` endpoints, and use `PUT`, `PATCH`, `POST` and `DELETE` to change data through the endpoints that accept them, by answering with the matching CORS allow headers. The system SHALL NOT allow cross-origin requests that use any method other than `GET`, `HEAD`, `OPTIONS`, `PUT`, `PATCH`, `POST` or `DELETE`, and SHALL NOT allow other origins.

#### Scenario: Loopback origin allowed
- **WHEN** a request to `GET /positions` carries `Origin: http://127.0.0.1:3000`
- **THEN** the response carries `Access-Control-Allow-Origin: http://127.0.0.1:3000`

#### Scenario: Other origin not allowed
- **WHEN** a request to `GET /positions` carries `Origin: https://example.com`
- **THEN** the response carries no `Access-Control-Allow-Origin` header

#### Scenario: Rename allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `PUT`
- **THEN** the response lists `PUT` as an allowed method

#### Scenario: Transaction changes allowed cross-origin
- **WHEN** preflight `OPTIONS` requests from `http://127.0.0.1:3000` ask to use `PATCH`, `POST` and `DELETE`
- **THEN** the response lists each as an allowed method

#### Scenario: Writes not allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from the other origin `https://example.com` asks to use `DELETE`
- **THEN** the response does not allow that origin

#### Scenario: Other methods not allowed cross-origin
- **WHEN** a preflight `OPTIONS` request from `http://127.0.0.1:3000` asks to use `TRACE`
- **THEN** the response does not list `TRACE` as an allowed method

### Requirement: Set account friendly name endpoint
The system SHALL provide a `PUT /positions/accounts/{account}` endpoint, where `{account}` is an account name as listed by `GET /positions` (URL-decoded, so `Fidelity%201234` names `Fidelity 1234`). Its body SHALL be a JSON object with the single field `friendly_name`, a string or `null`. The system SHALL trim surrounding whitespace from the string. A non-empty trimmed name of at most 50 characters SHALL be set as the account's friendly name, replacing any existing one. A `null` or empty (after trimming) name SHALL clear it. The system SHALL respond 200 with the JSON body `{"account": <account>, "friendly_name": <stored name or null>}`. The endpoint SHALL NOT require authentication.

#### Scenario: Name set
- **WHEN** a client sends `PUT /positions/accounts/Fidelity%201234` with `{"friendly_name": "Roth IRA"}` and the account has positions
- **THEN** the system responds 200 with `{"account": "Fidelity 1234", "friendly_name": "Roth IRA"}` and later `GET /positions` items for that account show `account_friendly_name` `Roth IRA`

#### Scenario: Name trimmed
- **WHEN** a client sends `{"friendly_name": "  Roth IRA  "}`
- **THEN** the stored and returned name is `Roth IRA`

#### Scenario: Name replaced
- **WHEN** the account already has the name `Roth IRA` and a client sends `{"friendly_name": "Brokerage"}`
- **THEN** the system responds 200 and the account's name is `Brokerage`

#### Scenario: Name cleared with null
- **WHEN** a client sends `{"friendly_name": null}` for an account that has a name
- **THEN** the system responds 200 with `friendly_name` `null` and the account's positions show `account_friendly_name` `null`

#### Scenario: Name cleared with blank text
- **WHEN** a client sends `{"friendly_name": "   "}`
- **THEN** the system responds 200 with `friendly_name` `null` and the account has no friendly name

#### Scenario: Longest name accepted
- **WHEN** a client sends a name of exactly 50 characters
- **THEN** the system responds 200 and stores it

### Requirement: Invalid friendly name requests and failures
The system SHALL respond 422, without changing anything, when the body is missing or is not a JSON object, when it contains any field other than `friendly_name`, when `friendly_name` is missing or is neither a string nor `null`, or when the trimmed name is longer than 50 characters. It SHALL respond 404 with `detail` `account not found` when no position is stored for the account, including when clearing a name. It SHALL respond 500 with `detail` `could not save the account name to the database` when the database fails, leaving the stored name unchanged.

#### Scenario: Too long
- **WHEN** a client sends a name of 51 characters
- **THEN** the system responds 422 and the stored name is unchanged

#### Scenario: Wrong type
- **WHEN** a client sends `{"friendly_name": 5}`
- **THEN** the system responds 422

#### Scenario: Missing field
- **WHEN** a client sends `{}`
- **THEN** the system responds 422

#### Scenario: Unknown field
- **WHEN** a client sends `{"friendly_name": "Roth IRA", "account": "Other"}`
- **THEN** the system responds 422 and nothing changes

#### Scenario: Unknown account
- **WHEN** a client sends a valid body for account `Nonexistent 0000`, which has no positions
- **THEN** the system responds 404 with `detail` `account not found` and no name is stored

#### Scenario: Database failure
- **WHEN** the database cannot be opened and a client sends a valid request
- **THEN** the system responds 500 with `detail` `could not save the account name to the database`
