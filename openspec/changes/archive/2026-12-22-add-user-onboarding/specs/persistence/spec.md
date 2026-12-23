## ADDED Requirements

### Requirement: Data belongs to the user
Every transaction, investment position, investment account name, category and rule stored while a user exists SHALL carry that user's `user_id`. Creating the user SHALL also assign records already stored, such as the default categories, in one step with saving the user. The database SHALL refuse a record whose `user_id` matches no user.

#### Scenario: Unknown user
- **WHEN** a record is written with a `user_id` that belongs to no user
- **THEN** the write fails and nothing changes

#### Scenario: Default categories
- **WHEN** the user is created in a new database
- **THEN** every default category carries the `user_id`

#### Scenario: New data
- **WHEN** a refresh or a manual action stores a record after onboarding
- **THEN** it carries the `user_id`
