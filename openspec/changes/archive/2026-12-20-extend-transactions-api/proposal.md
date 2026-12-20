## Why

The Transactions page prototype needs things the API cannot do yet: track which transactions have been reviewed, keep notes, correct a date, add a transaction by hand, undo a delete, and pick from a managed list of categories. A browser page also cannot call `PATCH`, `POST` or `DELETE` cross-origin today. This change adds that backend support so the UI change that follows can be built on it.

## What Changes

- Transactions gain a **review status**: unreviewed until marked reviewed, settable through `PATCH`. Refreshes never change it.
- Transactions gain free-text **notes** and an **edited date** that overrides the date taken from the email timestamp. `start_date` and `end_date` list filters use the edited date when there is one.
- New `POST /transactions` creates a transaction by hand. It starts unreviewed, has no source email, and is flagged `manual` in responses.
- New `POST /transactions/restore` reverses soft deletion so the UI can offer Undo.
- List items and update responses gain `transaction_date`, `reviewed`, `notes` and `manual`.
- **Categories become a managed list.** A new `categories` store (name, optional color) is seeded with the default categories, filled in from categories already in use, and exposed through `GET /categories` and `POST /categories`. Setting a transaction's category to a name that is not in the list is rejected with 422; a stored category keeps the list's spelling.
- `transactions.source_email_id` becomes optional (still unique when present) so a manual transaction needs no placeholder. Existing databases are upgraded in place with a table rebuild that keeps all rows, tags and deletion times.
- CORS now also allows `PATCH`, `POST` and `DELETE` from loopback origins. **BREAKING** for the current rule that cross-origin writes other than `PUT` are refused.

## Capabilities

### New Capabilities

- `category-api`: the managed category list and its read and create endpoints.

### Modified Capabilities

- `transaction-api`: new list fields, new editable fields, create and restore endpoints, category validation, edited date used by date filters.
- `persistence`: optional source email ID, review status, notes, edited date, manual transactions, categories storage, restoring deleted transactions, and the in-place upgrade.
- `position-api`: the cross-origin rule now allows `PATCH`, `POST` and `DELETE`.

## Impact

- Code: `api/db.py` (schema, upgrade, queries), `api/schemas.py`, `api/routers/transactions.py`, new `api/routers/categories.py`, `api/main.py` (router and CORS methods).
- Tests: `tests/db/test_db.py`, `tests/api/` (transactions, categories, CORS in `tests/api/test_main.py`), and `tests/integration/test_compose_hot_reload.py` only if its inserts rely on `NOT NULL` behavior.
- Data: one-time table rebuild on first open of an existing database. No UI changes; the Transactions page is a separate change (`add-transactions-page`).
