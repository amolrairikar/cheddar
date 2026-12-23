# ui-settings-account Specification

## Purpose

Lets the user change their name and mail settings after onboarding, such as when an app password is replaced.

## Requirements

### Requirement: Account page
The Settings Account page SHALL show the first name, email and folder names, and an empty password field whose note says to leave it blank to keep the current password. The password field SHALL be labelled as in onboarding. Saving SHALL confirm success, or show the reason for a failure while keeping the entries. It SHALL prevent a second submission while saving. If the user cannot be loaded, the page SHALL offer a retry.

#### Scenario: Replace the app password
- **WHEN** the user enters a new password and saves
- **THEN** success is confirmed and the password field is emptied

#### Scenario: Failed verification
- **WHEN** saving reports that sign-in failed
- **THEN** the error is shown and the entries remain

#### Scenario: Name only
- **WHEN** the user changes only their first name and saves
- **THEN** it is saved without a password
