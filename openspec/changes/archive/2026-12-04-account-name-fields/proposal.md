## Why

Users will want to give an investment account a friendly name, but transactions only carry the account label parsed from the email. Renaming the stored field to say it is the original label, and adding a place for a friendly name, sets up the database for that feature before any endpoint can set it.

## What Changes

- Rename the transaction `account` field to `original_account_name`: the stored column, the `GET /transactions` response key, and the `account` filter parameter (now `original_account_name`). **BREAKING** for API clients.
- Add a nullable `friendly_account_name` to stored transactions. `GET /transactions` items return it, `null` until set.
- `friendly_account_name` cannot be modified through the API yet; `PATCH /transactions/{id}` rejects it like other protected fields.
- Existing databases are upgraded in place; stored account values are kept.
- Investment positions, the position API and parser output are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `persistence`: transaction rows store `original_account_name` and a nullable `friendly_account_name`; existing databases are upgraded in place.
- `transaction-api`: list items use `original_account_name` and add `friendly_account_name`; the filter parameter is renamed; update rejects both account fields.

## Impact

- Code: `api/db.py`, `api/schemas.py`, `api/routers/transactions.py`. The UI does not read the `account` key.
- Data: one column renamed and one nullable column added on `transactions`, applied automatically to existing databases.
- API: breaking rename of the response key and filter parameter. No new dependencies.
