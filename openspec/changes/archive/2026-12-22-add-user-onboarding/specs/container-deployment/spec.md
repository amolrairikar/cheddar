## REMOVED Requirements

### Requirement: API configuration from .env
**Reason**: Mail credentials and folder names are no longer read from `.env`.
**Migration**: Replaced by "API settings from .env"; enter mail settings through onboarding.

## ADDED Requirements

### Requirement: API settings from .env
The Compose stack SHALL pass the variables in the repository's `.env` file to the API container, so the mail host and encryption key in `.env` are available to the API.

#### Scenario: Encryption key reaches the API
- **WHEN** `.env` defines a valid `CHEDDAR_SECRET_KEY` and the stack is running
- **THEN** `GET /user` reports that a usable key is configured

#### Scenario: Missing .env
- **WHEN** the stack is started without a `.env` file
- **THEN** the stack fails to start with a clear error and does not start the API without configuration
