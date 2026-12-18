## ADDED Requirements

### Requirement: Investment account friendly names
The system SHALL store at most one friendly name per investment account, identified by the account's name as stored on its positions. A friendly name SHALL be a non-empty text. Setting a friendly name for an account that already has one SHALL replace it, and clearing it SHALL remove it so that the account has none. Friendly names SHALL be kept separately from positions: saving, replacing or adding positions SHALL NOT change, add or remove any friendly name. Opening a database that has no friendly name storage SHALL add it without removing or changing any stored data, and opening an already upgraded database SHALL change nothing.

#### Scenario: Name set
- **WHEN** the friendly name `Roth IRA` is set for account `Fidelity 1234`
- **THEN** that account's friendly name is `Roth IRA`

#### Scenario: Name replaced
- **WHEN** account `Fidelity 1234` has the friendly name `Roth IRA` and `Brokerage` is set
- **THEN** its friendly name is `Brokerage` and only one name is stored for it

#### Scenario: Name cleared
- **WHEN** the friendly name of account `Fidelity 1234` is cleared
- **THEN** the account has no friendly name

#### Scenario: Positions re-saved
- **WHEN** account `Fidelity 1234` has a friendly name and a new position summary for it is saved, including a position that replaces a stored one
- **THEN** its friendly name is unchanged

#### Scenario: Older database upgraded
- **WHEN** a database created before friendly names that holds positions is opened
- **THEN** the positions are unchanged and no account has a friendly name
