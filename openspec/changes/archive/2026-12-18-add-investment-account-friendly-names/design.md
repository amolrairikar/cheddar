## Context

Positions are stored one row per (account, ticker, snapshot_date) in `investment_positions`, and every refresh re-inserts rows with replace semantics (`save_position_summary`). Accounts have no table of their own, and `GET /positions` returns flat position rows that the UI groups by `account`. Database schema is created by `connect()` through `executescript(SCHEMA)` with `CREATE TABLE IF NOT EXISTS`, and `_upgrade` only handles columns added to `transactions`. CORS currently allows only `GET`, `HEAD` and `OPTIONS` from loopback origins. In the UI, the account row is a single `<button>` that toggles expansion. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Persist one optional friendly name per account that survives refreshes.
- Deliver the name to the UI in the existing `GET /positions` response, with no extra request.
- Keep the UI edit control accessible and independent of the expand/collapse toggle.

**Non-Goals:**
- Friendly names for transactions' accounts (they already have `friendly_account_name`; linking the two is out of scope).
- Account-level metadata other than the name, account creation or deletion, or renaming the raw account name.
- Authentication or any change to the loopback-only CORS model beyond allowing `PUT`.

## Decisions

**Separate `investment_accounts` table, not a column on `investment_positions`.** A new table `investment_accounts(account TEXT PRIMARY KEY, friendly_name TEXT NOT NULL)` holds the names. A column on positions would be duplicated on every ticker and snapshot row, require a mass update on rename, and could be wiped when a refresh replaces rows. `CREATE TABLE IF NOT EXISTS` in `SCHEMA` upgrades existing databases automatically, so `_upgrade` is untouched. Alternative: a column plus a re-copy on every save, rejected as fragile.

**Name stored only when set.** Clearing deletes the row, so "no name" is the absence of a row, never an empty string, and `friendly_name` can be `NOT NULL`.

**Join on read.** `list_positions` does a `LEFT JOIN` on `investment_accounts` and returns `account_friendly_name`. Alternative: a separate `GET /positions/accounts` that the UI merges, rejected as an extra request and merge logic for no benefit at this data size. Only the current, unfiltered and date-range queries need the extra column; they share one query builder.

**`PUT /positions/accounts/{account}` with `{"friendly_name": str|null}`.** PUT fits because the call sets the name to a given value and is idempotent. The account is a path segment, not a body field, so the identity cannot be changed through the body (`extra="forbid"` rejects it). `null`, empty or whitespace-only text clears. Length is capped at 50 after trimming, validated by the request model so it yields 422. 404 is returned when the account has no positions, which also covers clearing a name for an unknown account. The check and the write run in one database transaction. Alternative: PATCH on `/positions/{account}` was rejected because `/positions` is a collection of positions that must stay uneditable (405).

**CORS allows `PUT`.** The browser must preflight `PUT`, so `allow_methods` gains `PUT`. `PATCH` and `DELETE` stay blocked cross-origin, and the origin regex is unchanged.

**UI: split the row header.** The current whole-row `<button>` cannot contain another button. The header becomes a container holding a toggle button (chevron plus accessible name, `aria-expanded`) and a title area with the edit button as a sibling, so neither triggers the other. Clicking the title text no longer toggles, only the chevron button does; the toggle button keeps a 44px target. Editing state is local to the table component (`editing` account name, draft text, saving flag, error) so only one editor exists at a time. After a successful `PUT`, the page patches `account_friendly_name` in its loaded positions instead of refetching. Alternative: refetch all positions with `start_date=1970-01-01` (the page's current request), rejected as heavy for a one-field change.

**No helper text under the input.** The prototype's subtext was removed at the user's request; length is enforced with `maxLength` and the server's 422 is the backstop.

## Risks / Trade-offs

- [A raw account name is renamed by the institution's email format, orphaning its friendly name] → The name stays in the table but is no longer joined to any position; harmless, and a new name can be set for the new account name.
- [Allowing `PUT` cross-origin lets any page on a loopback origin rename accounts] → The API has no authentication, is loopback-only, and the effect is a cosmetic label; documented in the proposal.
- [Row header restructure changes click behavior (only the chevron toggles)] → Covered by specs and tests; the toggle keeps a large target and the same accessible state.
- [Concurrent refresh replacing positions during a rename] → Names live in their own table, so a refresh cannot lose or overwrite them.
