## 1. Database

- [x] 1.1 Add the `investment_accounts` table to `SCHEMA` in `api/db.py` and add a DB test that opening an old database (positions only) keeps its rows and has no names
- [x] 1.2 Add `set_account_friendly_name` (upsert; blank or `None` deletes; returns False when the account has no positions) and tests for set, replace, clear, and unknown account
- [x] 1.3 Join the names into `list_positions` as `account_friendly_name` and test: name present, `None` when unset, both default and date-range queries, and the name surviving a re-save of positions

## 2. API

- [x] 2.1 Add `account_friendly_name: str | None` to `PositionOut` and a request/response model for the rename (`extra="forbid"`, trimmed, max 50) in `api/schemas.py`; verify `GET /positions` tests show the field
- [x] 2.2 Add `PUT /positions/accounts/{account}` in `api/routers/positions.py` with 200/404/422/500 behavior and tests for each scenario in the position-api spec
- [x] 2.3 Add `PUT` to the CORS `allow_methods` in `api/main.py` and tests that a preflight for `PUT` is allowed and for `DELETE` and `PATCH` is not

## 3. UI

- [x] 3.1 Add `account_friendly_name` to `Position` and `friendlyName` to `AccountGroup` in `ui/src/lib/positions.ts`, carry it through `currentGroups`, and extend `positions.test.ts` to verify it
- [x] 3.2 Add `renameAccount(account, name)` using `PUT` with `encodeURIComponent`, throwing on a non-OK response, and verify with a unit test using a stubbed `fetch`
- [x] 3.3 Restructure the account row in `PositionsTable.tsx` into a toggle button plus title area and edit button, and show `name (friendlyName)`; verify the toggle still expands and collapses and the edit button does not
- [x] 3.4 Implement the inline editor (focus and select, 50-character limit, Save/Enter, Cancel/Escape, saving and error states, one editor at a time, no helper text) with styles in `ui/src/index.css`; wire it in `InvestmentsPage.tsx` to patch loaded positions and show a status confirmation and verify each ui-investments scenario in the browser

## 4. Wrap-up

- [x] 4.1 Run the Python tests, the UI tests, and lint, and verify all pass
- [x] 4.2 Run the stack, rename an account, reload and confirm persistence, trigger `/refresh` and confirm the name survives, clear the name and confirm the row reverts
