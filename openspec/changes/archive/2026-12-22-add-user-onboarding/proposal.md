## Why

Cheddar's data belongs to no one, and mail settings can only be changed by editing `.env`. Introducing a user, set up through an onboarding screen, ties data to that user and lets the mail settings be entered and fixed in the UI.

## What Changes

- A `users` table holding a generated UUID `user_id`, first name, IMAP email, encrypted IMAP password and the pending, processed and failed folder names.
- A three-step onboarding flow (name, email, folders), shown until a user exists, that ends on a summary with a **Launch app** button to the Dashboard.
- Before saving, the API signs in to the mail server and checks that the three folders exist. Nothing is saved if that fails.
- A Settings > Account page to change the name, email, password and folders, verified the same way.
- Every transaction, position, account name, category and rule gets the user's `user_id`, a foreign key to `users`. Default categories, seeded before a user exists, are assigned when the user is created.
- `POST /refresh` uses the saved mail settings, and responds 409 until a user exists.
- A new `.env` variable, `CHEDDAR_SECRET_KEY`, encrypts the saved password. It is required to create a user.
- **BREAKING**: a clean cutover. `CHEDDAR_IMAP_USER`, `_PASSWORD` and the three folder variables are no longer read, and existing data is not migrated to a user: start from an empty database.

Not included: ports (they stay in `.env`), an IMAP server field (`CHEDDAR_IMAP_HOST` still applies), more than one user, sign-in or API authentication.

## Capabilities

### New Capabilities
- `user-account`: the user record, its API, mail verification and password protection
- `ui-onboarding`: the first-run onboarding flow
- `ui-settings-account`: the Settings > Account page

### Modified Capabilities
- `refresh-api`: where mail settings come from, and the response before onboarding
- `email-loader`: only the host is read from the environment
- `persistence`: data is owned by a user
- `container-deployment`: which settings `.env` passes to the API
- `ui-app`: the Account page's route and sidebar link

## Impact

- API: `db.py`, `main.py`, `schemas.py`, a new users router, `email_parser/loading`
- UI: `App.tsx`, `lib/route.ts`, `AppSidebar.tsx`, new onboarding and account pages
- New dependency: `cryptography`
- Tests: Playwright seed, mocks and config need a user and a key
- Docs: `README.md`, `docs/email-inbox-setup.md`
- Mockup: https://claude.ai/artifact/4APh1u5sNN1WxU1rnAmVYS
