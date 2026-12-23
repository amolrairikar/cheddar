## ADDED Requirements

### Requirement: Mail settings source
`POST /refresh` SHALL use the user's email, password and folder names, with the host from `CHEDDAR_IMAP_HOST` or its default. A saved password that cannot be decrypted SHALL be treated as an invalid mail configuration.

#### Scenario: Saved settings
- **WHEN** the user's pending folder is `alerts`
- **THEN** refresh reads `alerts`

#### Scenario: Unreadable password
- **WHEN** the encryption key has changed
- **THEN** refresh responds 500 naming `CHEDDAR_SECRET_KEY`, with no password in the body

## MODIFIED Requirements

### Requirement: Refresh error responses
The system SHALL report refresh failures with distinct HTTP status codes and SHALL NOT include mail credentials in any response body. A refresh requested before a user exists SHALL produce HTTP 409 with a message saying to complete onboarding, without contacting the mail server. A missing or invalid mail configuration SHALL produce HTTP 500 with a message naming the missing setting. A failure to log in to, select the folder in, or search the mailbox, or to move emails to the processed or failed folder, SHALL produce HTTP 502. A failure to save results to the database SHALL produce HTTP 500; in that case nothing from the refresh SHALL be stored and no email SHALL be moved, so the emails remain in the pending folder for the next refresh.

#### Scenario: Mail configuration missing
- **WHEN** a user exists and a client sends `POST /refresh` without `CHEDDAR_SECRET_KEY` configured
- **THEN** the system responds 500, the message names the missing setting, and no credential value appears in the body

#### Scenario: Mail server rejects login
- **WHEN** a client sends `POST /refresh` and the mail server rejects the login
- **THEN** the system responds 502 and the password does not appear in the body

#### Scenario: Mailbox folder cannot be selected or searched
- **WHEN** a client sends `POST /refresh` and the configured folder cannot be selected or searched
- **THEN** the system responds 502

#### Scenario: Destination folder missing
- **WHEN** a client sends `POST /refresh` and the processed or failed folder does not exist in the mailbox
- **THEN** the system responds 502 with a message naming that folder

#### Scenario: Database failure
- **WHEN** a client sends `POST /refresh` and saving to the database fails
- **THEN** the system responds 500, nothing from that refresh is stored, and every email remains in the pending folder

#### Scenario: Retry after database failure
- **WHEN** a refresh fails because of a database error and the problem is then fixed and a client sends `POST /refresh` again
- **THEN** the same emails are processed, saved and moved

#### Scenario: Retry after failed move does not duplicate
- **WHEN** a refresh saves its transactions but moving emails fails with 502, leaving the emails in the pending folder, and a client sends `POST /refresh` again
- **THEN** the second refresh responds 200, moves the emails, and the database holds exactly one transaction per email

#### Scenario: Before onboarding
- **WHEN** no user exists and a client sends `POST /refresh`
- **THEN** the system responds 409 saying to complete onboarding
