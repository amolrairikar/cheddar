## 1. Database

- [x] 1.1 Add the `users` table with its single-row index and user read/create/update functions; verify with tests for UUID format and rejection of a second user
- [x] 1.2 Add `user_id` columns, upgrade steps and insert triggers; verify the existing upgrade tests still pass and that each table is stamped after a user exists
- [x] 1.3 Fill `user_id` on already stored rows (default categories) in the transaction that creates the user; verify with tests, including rollback on failure
- [x] 1.4 Declare each `user_id` column as a foreign key to `users`; verify with a test that all five tables have it and refuse an unknown id

## 2. Encryption and mail

- [x] 2.1 Add `cryptography` and an encrypt/decrypt module keyed by `CHEDDAR_SECRET_KEY`; verify with tests for round trip, missing, malformed and changed key
- [x] 2.2 Add the verification method to `ImapLoader`; verify with the IMAP fakes: success, rejected login, missing folders, network failure, mailbox unchanged
- [x] 2.3 Replace `ImapConfig.from_env` with configuration from the user and use it in `/refresh`; verify with tests for the host setting, 409 before onboarding and an unreadable password

## 3. API

- [x] 3.1 Add schemas and `routers/users.py` (`GET`/`POST`/`PATCH /user`); verify with API tests for every scenario in the `user-account` spec
- [x] 3.2 Keep passwords out of 422 responses and logs; verify with tests that search response bodies and log records
- [x] 3.3 Verify `uv run pytest` passes at 100% coverage, and `uv run ruff check` and `uv run ty check` are clean

## 4. UI

- [x] 4.1 Add user API functions and the gate in `App.tsx`; verify with tests for first run, returning user, error with retry and missing key
- [x] 4.2 Build the onboarding page (three steps, summary, Launch app) from the mockup; verify with tests for every `ui-onboarding` scenario
- [x] 4.3 Build the Account page, route and sidebar link; verify with tests for every `ui-settings-account` scenario and the routing change
- [x] 4.4 Seed a user and key for Playwright, update mocks, and add onboarding and account specs including accessibility; verify `npm run test:e2e` passes
- [x] 4.5 Verify the UI unit tests, lint and build pass
- [x] 4.6 Add a copy button beside the key command; verify with tests for a successful and a failed copy
- [x] 4.7 Show a one-step command that adds the key to `.env` only when it has none; verify by running it against a scratch file

## 5. Docs and end to end

- [x] 5.1 Update `README.md` (key, onboarding, removed variables, clean cutover) and `docs/email-inbox-setup.md`; verify the key command produces a key the API accepts
- [x] 5.2 Delete the database on the volume, run `docker compose up --build`, onboard, then refresh; verify categories and new rows carry the `user_id`, and check desktop and phone widths
