## MODIFIED Requirements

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
