## Why

Categories can only be listed and created, so a user cannot fix a name, change a color or remove one they do not want, and there is no page for it. The default categories also do not match how spending is tracked: "Bills & Utilities" is wider than needed, "Income" and "Transfer" are not useful as spending categories, there is no category for gas, and "Home" is vague. Categories also have no way to separate money coming in from money going out, so income needs its own categories (paycheck, bonus, stock plan) kept apart from expenses.

## What Changes

- Every category belongs to exactly one group, **Income** or **Expenses**. `GET /categories` returns each category's `group`, and `POST /categories` requires a `group`.
- **BREAKING**: `POST /categories` rejects a body without `group` with 422.
- Expenses defaults: rename "Bills & Utilities" to "Utilities" and "Health" to "Health & Wellness" (keeping their colors), replace "Home" with "Mortgage/Rent" (keeping Home's color), add "Gas", "Medical", "Miscellaneous", "Alcohol & Bars", "Auto" and "Streaming", and remove "Income" and "Transfer". The Expenses defaults are Groceries, Dining, Transport, Shopping, Utilities, Entertainment, Health & Wellness, Travel, Mortgage/Rent, Gas, Medical, Miscellaneous, Alcohol & Bars, Auto and Streaming.
- Income defaults, new: Paycheck, Bonus and Stock Plan.
- The default list goes from eleven to eighteen categories.
- `GET /categories` also returns each category's `transaction_count`.
- New `PATCH /categories/{name}` renames or recolors a category (never regroups it) and renames it on all its transactions. New `DELETE /categories/{name}` removes a category and sets its transactions to uncategorized.
- A default that was deleted or renamed is not added back when the database is next opened.
- The category picker on the Transactions page ("+ New") creates the category in the Income group for an income transaction and in the Expenses group for an expense, including while adding a transaction.
- The category picker in the transaction panel (editing and adding) lists only the categories of the group matching the transaction's direction, plus a current category from the other group. The bulk "Set category" menu and the category filter still list every category.
- New Settings section in the sidebar with a **Categories** subsection, and a Categories page at `#settings/categories` to add, rename, recolor and delete categories. A prototype of the page was agreed in design review.
- Existing databases are migrated once, the first time they are opened by the new version: `Bills & Utilities` becomes `Utilities`, `Health` becomes `Health & Wellness` and `Home` becomes `Mortgage/Rent`, with their transactions moving along (merged into the new category if it already exists), and `Income` and `Transfer` are deleted, leaving their transactions uncategorized. Every other category in an older database is kept, placed under Expenses.

## Capabilities

### New Capabilities

- `ui-settings-categories`: the Settings Categories page and its category editor.

### Modified Capabilities

- `category-api`: the "Default categories", "List categories endpoint", "Create category endpoint" and "Cross-origin category access" requirements change to list the new defaults and to carry a `group` and a transaction count; new "Update category endpoint" and "Delete category endpoint" requirements.
- `persistence`: the "Categories storage" requirement stores a group per category, lists the new defaults, seeds each default only once and states that dropped defaults are not removed from an existing database; new "Renaming and deleting categories" requirement.
- `ui-transactions`: the "Transaction detail panel" requirement states which group "+ New" creates a category in.
- `ui-app`: the "Page routing" requirement adds `#settings/categories` and the Settings section of the sidebar.

## Impact

- `api/db.py`: `DEFAULT_CATEGORIES`, the `categories` table, the schema upgrade, `list_categories`, `create_category`.
- `api/schemas.py`: `CategoryItem`, `CategoryCreate` and a new update body.
- `api/routers/categories.py`: the new `PATCH` and `DELETE` endpoints.
- `ui/src/components/AppSidebar.tsx`, `ui/src/lib/route.ts`, `ui/src/App.tsx`, `ui/src/lib/transactions.ts` (API client) and a new Categories page component.
- Tests and e2e seed data that use "Bills & Utilities" or "Home" as a default category, or create categories without a group (`tests/db/test_db.py`, `tests/api/test_main.py`, `ui/e2e/seed.py`).
- An existing database is changed on its first open: five old default categories are renamed, merged or deleted, and the transactions in `Income` and `Transfer` lose their category.
