## ADDED Requirements

### Requirement: Rules applied to refreshed transactions
Every transaction saved by `POST /refresh` SHALL have the stored rules applied as part of the same atomic save as the parsed results, before any email is moved, so a transaction a refresh adds is already categorized, renamed, tagged or split by the rules that match it. A transaction that was already stored for the same email SHALL NOT be changed by the refresh, and applying rules SHALL NOT change the response of `POST /refresh`. If applying the rules fails, the refresh SHALL fail with 500, save nothing and move no email.

#### Scenario: New transaction is ruled
- **WHEN** a rule sets category `Gas` for merchant containing `shell` and a refresh parses a transaction for `SHELL OIL 5744`
- **THEN** after the refresh the stored transaction has category `Gas`

#### Scenario: Existing transaction unchanged
- **WHEN** a refresh parses an email whose transaction is already stored
- **THEN** that transaction is not changed

#### Scenario: Rule failure fails the refresh
- **WHEN** applying the rules to a parsed transaction fails
- **THEN** the system responds 500, no parsed result is saved and no email is moved
