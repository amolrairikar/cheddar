## Why

Investment accounts appear on the Investments page only under the raw name parsed from the institution's email (e.g. "Fidelity 1234"), which says little about what the account is for. Users want to give an account a friendly name such as "Roth IRA" and see it next to the raw name.

## What Changes

- Store an optional friendly name per investment account, separately from the position rows so that refreshes never overwrite it.
- `GET /positions` items gain `account_friendly_name` (`null` when none is set).
- New `PUT /positions/accounts/{account}` endpoint sets or clears an account's friendly name.
- CORS allows `PUT` from loopback origins so the UI can call the new endpoint. Other non-read methods stay blocked.
- Investments page shows the friendly name in parentheses after the account name, e.g. "Fidelity 1234 (Roth IRA)", and lets the user rename an account inline with an edit button beside the expand/collapse toggle.

## Capabilities

### New Capabilities
<!-- None: all behavior extends existing capabilities. -->

### Modified Capabilities
- `persistence`: adds storage for investment account friendly names that survives position re-saves.
- `position-api`: adds `account_friendly_name` to listed positions, adds the rename endpoint and its errors, and allows `PUT` cross-origin from loopback pages.
- `ui-investments`: shows the friendly name in the account row and adds inline renaming.

## Impact

- API: `api/db.py` (new table, upsert/clear function, join in `list_positions`), `api/routers/positions.py` (new endpoint), `api/schemas.py`, `api/main.py` (CORS methods).
- UI: `ui/src/lib/positions.ts`, `ui/src/components/PositionsTable.tsx`, `ui/src/components/InvestmentsPage.tsx`, `ui/src/index.css`.
- Existing databases gain the new table automatically on open; no data is changed. No new dependencies.
- Allowing `PUT` cross-origin means any page on a loopback origin can rename accounts; the API already has no authentication and is limited to loopback origins.
