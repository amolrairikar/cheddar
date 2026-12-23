# ui-onboarding Specification

## Purpose

Walks a first-time user through naming themselves and connecting their mailbox before they reach the app.

## Requirements

### Requirement: Onboarding gate
When no user exists, the UI SHALL show onboarding in place of the app at every address, without the sidebar. When a user exists, it SHALL NOT show onboarding. If it cannot tell, it SHALL show an error with a way to retry, not onboarding. If no usable encryption key is configured, onboarding SHALL say how to set `CHEDDAR_SECRET_KEY` before asking for anything. It SHALL give a single command that adds a generated key to `.env` and leaves an existing key in place. That command SHALL have a copy button beside it, which confirms a successful copy and says so if copying fails.

#### Scenario: First run
- **WHEN** no user exists and someone opens `#transactions`
- **THEN** onboarding is shown

#### Scenario: Returning user
- **WHEN** a user exists
- **THEN** the requested page is shown

#### Scenario: API down
- **WHEN** the user cannot be read
- **THEN** an error with a retry button is shown

#### Scenario: Copying the key command
- **WHEN** no usable key is configured and the user activates the copy button
- **THEN** the command is on the clipboard and the button shows it was copied

### Requirement: Three steps
Onboarding SHALL have three steps with a progress indicator: first name; email and password; and pending, processed and failed folder names. The folder names SHALL be pre-filled with `transactions-pending`, `transactions-processed` and `transactions-failed`, and the step SHALL say they can be changed. Moving back SHALL keep what was entered. A step with missing or invalid input SHALL say what is wrong and not advance. There SHALL be no step for ports.

#### Scenario: Missing name
- **WHEN** the first name is blank and the user continues
- **THEN** an error is shown and the step does not change

#### Scenario: Going back
- **WHEN** the user goes back from the folders step
- **THEN** the email entered is still there

### Requirement: Password field by provider
The password field SHALL be labelled "App password", with the note "Gmail needs an app password, not your Google account password.", when the email ends in `@gmail.com` or `@googlemail.com` (ignoring case), and "Password", without the note, otherwise. The password SHALL be hidden unless the user chooses to show it.

#### Scenario: Gmail address
- **WHEN** the email is `alex@gmail.com`
- **THEN** the field reads "App password" and the note is shown

#### Scenario: Other address
- **WHEN** the email is `alex@example.com`
- **THEN** the field reads "Password" and no note is shown

### Requirement: Finish and launch
Finishing SHALL save the user. While mail is being checked the UI SHALL show that and prevent a second submission. On failure it SHALL show the reason on the step holding the problem, keeping every entry. On success it SHALL show a summary without the password and a **Launch app** button that opens the Dashboard.

#### Scenario: Missing folder
- **WHEN** finishing reports that a folder does not exist
- **THEN** the folders step names it and the entries are kept

#### Scenario: Sign-in rejected
- **WHEN** finishing reports a failed sign-in
- **THEN** the email step shows the error

#### Scenario: Launch
- **WHEN** the user activates Launch app
- **THEN** the Dashboard is shown with the sidebar
