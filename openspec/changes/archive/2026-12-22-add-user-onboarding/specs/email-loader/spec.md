## REMOVED Requirements

### Requirement: Configuration from environment
**Reason**: The email, password and folder names now come from the saved user.
**Migration**: Complete onboarding. `CHEDDAR_IMAP_USER`, `CHEDDAR_IMAP_PASSWORD` and the folder variables can be removed from `.env`.

## ADDED Requirements

### Requirement: Loader configuration
The loader SHALL take the IMAP user, password and pending, processed and failed folder names from its caller, and SHALL NOT read them from the environment. The host SHALL be `CHEDDAR_IMAP_HOST`, or `imap.gmail.com` when not set, using TLS on port 993.

#### Scenario: Default host
- **WHEN** `CHEDDAR_IMAP_HOST` is not set
- **THEN** the loader connects to `imap.gmail.com` on port 993

#### Scenario: Old variables ignored
- **WHEN** `CHEDDAR_IMAP_FOLDER` is `INBOX` and the caller supplies `alerts`
- **THEN** the loader reads `alerts`
