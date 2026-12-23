# user-account Specification

## Purpose

Holds the person using cheddar and their mail settings, and lets the UI create and change them with the password kept protected.

## Requirements

### Requirement: User record
The system SHALL store a user with a `user_id` that it generates as a random (version 4) UUID, a first name, an IMAP email address, an IMAP password, and pending, processed and failed folder names. The `user_id` SHALL never change and SHALL NOT be accepted from a client. There SHALL be at most one user.

#### Scenario: User created
- **WHEN** a client creates a user with valid details
- **THEN** the system stores it with a new UUID `user_id` and responds 201 with the user

#### Scenario: Second user rejected
- **WHEN** a user exists and a client tries to create another
- **THEN** the system responds 409 and changes nothing

#### Scenario: Update keeps the id
- **WHEN** a client changes the first name
- **THEN** the `user_id` is unchanged

### Requirement: Read the user
`GET /user` SHALL report whether a user exists and whether a usable encryption key is configured. With a user, it SHALL return the `user_id`, first name, email and folder names. Without one, it SHALL return no user details. No response SHALL contain the password in any form.

#### Scenario: Before onboarding
- **WHEN** no user exists
- **THEN** the response reports no user and whether a usable key is configured

#### Scenario: After onboarding
- **WHEN** a user exists
- **THEN** the response has their details and no password, encrypted or not

### Requirement: Input validation
Creating or changing a user SHALL require a non-blank first name, an email address, a password when creating, and three folder names that are non-blank, different from each other ignoring case, and made of printable ASCII without `"` or `\`. Surrounding spaces SHALL be trimmed from all of these except the password. An invalid request SHALL be rejected with 422 naming the field, and the response SHALL NOT repeat the password.

#### Scenario: Duplicate folders
- **WHEN** the pending and failed folders are both `alerts`
- **THEN** the system responds 422 and saves nothing

#### Scenario: Rejected request with a password
- **WHEN** a request containing a password fails validation
- **THEN** the response body does not contain the password

### Requirement: Mail verification
Before saving a new user, or a change to the email, password or a folder name, the system SHALL sign in to the mail server with the resulting settings and check that all three folders can be opened, without changing the mailbox. If any check fails, nothing SHALL be saved. A rejected sign-in and missing folders SHALL be reported as 422, naming every missing folder; a server that cannot be reached SHALL be reported as 502. No response SHALL contain the password. A change to the first name alone SHALL NOT contact the mail server.

#### Scenario: Wrong password
- **WHEN** the mail server rejects the sign-in
- **THEN** the system responds 422 saying sign-in failed and saves nothing

#### Scenario: Missing folders
- **WHEN** the processed and failed folders do not exist
- **THEN** the system responds 422 naming both and saves nothing

#### Scenario: Server unreachable
- **WHEN** the connection fails or times out
- **THEN** the system responds 502 and saves nothing

### Requirement: Change the user
The system SHALL let a client change the first name, email, password and folder names. An omitted or blank password SHALL keep the saved one. Changing a user when none exists SHALL respond 404.

#### Scenario: Password left blank
- **WHEN** a client changes a folder name and sends no password
- **THEN** verification uses the saved password and it stays saved

### Requirement: Password protection
The system SHALL store the password only encrypted, with a key taken from `CHEDDAR_SECRET_KEY` and never stored in the database. It SHALL NOT log the password. Without a usable key, creating a user, and any change needing the password, SHALL fail with a message naming `CHEDDAR_SECRET_KEY`, saving nothing.

#### Scenario: Database alone
- **WHEN** someone reads the database file
- **THEN** it does not contain the password in plain text

#### Scenario: Missing key
- **WHEN** `CHEDDAR_SECRET_KEY` is not set and a client tries to create a user
- **THEN** the request fails naming the variable and no user is saved

#### Scenario: Changed key
- **WHEN** the key differs from the one used to save the password
- **THEN** operations needing the password report that it must be entered again, and entering it again succeeds
