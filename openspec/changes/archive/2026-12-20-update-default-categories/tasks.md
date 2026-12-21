## 1. Storage and defaults

- [x] 1.1 In `api/db.py`, add a required `category_group` column (`Income` or `Expenses`) to the `categories` table, and to the schema upgrade so an older database gets it with every existing row set to `Expenses`; verify opening a database built with the old schema keeps its rows, all under Expenses
- [x] 1.2 Update `DEFAULT_CATEGORIES` to the eighteen defaults with a group each (Expenses: Groceries, Dining, Transport, Shopping, Utilities `#7a6a4f`, Entertainment, Health & Wellness `#2f9e9a`, Travel, Mortgage/Rent `#b5832d`, Gas `#c8553d`, Medical `#b8444f`, Miscellaneous `#8a8f98`, Alcohol & Bars `#8c3b5e`, Auto `#5a6b7d`, Streaming `#7e57c2`; Income: Paycheck `#2f6b2f`, Bonus `#4f9a5a`, Stock Plan `#1f7a6d`), and verify a new database lists exactly those eighteen with colors and groups and none of Bills & Utilities, Health, Home, Income or Transfer
- [x] 1.3 Add a `category_defaults_seeded` table and make `_seed_categories` insert, with its group, only defaults not yet recorded there and then record them, add stored-transaction categories under Expenses, and keep an existing category's group; verify a deleted or renamed default is not added back on reopen, an existing `Bonus` under Expenses is not duplicated or moved, and an older database gains the new defaults
- [x] 1.4 Update the `_seed_categories` docstring and the `DEFAULT_CATEGORIES` comment if they name old defaults, and verify with `grep` that no source file in `api/` names a removed default

- [x] 1.5 Add a `category_migrations` table and a migration in `api/db.py`, run on open before seeding, that renames or merges `Bills & Utilities`, `Health` and `Home` into `Utilities`, `Health & Wellness` and `Mortgage/Rent` (moving all their transactions), deletes `Income` and `Transfer` and uncategorizes their transactions, and records itself in the same database transaction; verify with db tests for rename keeping the color, merge into an existing target, case differences, deleted transactions, running once, no change when none of the old categories exist, and a forced failure changing and recording nothing

## 2. Category API

- [x] 2.1 Make `list_categories` and `create_category` in `api/db.py` carry `group` and `transaction_count` (active transactions only), and verify the list is still ordered by name ignoring case, and a deleted transaction is not counted
- [x] 2.2 Add `update_category` and `delete_category` to `api/db.py`: rename updates the category row and every transaction with it (deleted ones too, case-insensitive match) in one transaction, delete removes the row and sets those transactions' category to `NULL`, and a failure changes nothing; verify with db tests for rename, case-only rename, name clash, delete, unknown name and a forced failure
- [x] 2.3 In `api/schemas.py`, add `group` and `transaction_count` to `CategoryItem`, a required `group` limited to `Income` and `Expenses` to `CategoryCreate`, and an update body with optional `name` and `color` (at least one, no other fields); verify `POST /categories` gives 422 for a missing, lower-case or unknown group
- [x] 2.4 Add `PATCH /categories/{name:path}` and `DELETE /categories/{name:path}` to `api/routers/categories.py` with the status codes in the spec (200, 204, 404, 409, 422, 500), and verify with API tests including `Mortgage%2FRent`, `group` rejected with 422, and a duplicate name in the other group giving 409
- [x] 2.5 Verify the CORS preflight for `PATCH` and `DELETE` on `/categories/Dining` from a loopback origin is allowed

## 3. UI

- [x] 3.1 Extend `ui/src/lib/transactions.ts` (or a categories client) with `group` and `transactionCount` on `Category` and with `updateCategory` and `deleteCategory` calls that URL-encode the name, and verify `tsc` passes and unit tests cover `Mortgage/Rent`
- [x] 3.2 Add the `settings/categories` route in `ui/src/lib/route.ts` and `App.tsx`, and verify `parseRoute('#settings/categories')` returns it and an unknown hash still returns Investments
- [x] 3.3 In `AppSidebar.tsx`, add the non-link "Settings" heading with a settings icon and the indented Categories link marked current on that route, and verify the heading does nothing when activated and the link opens the page
- [x] 3.4 Build the Categories page: Income and Expenses sections with counts, rows (color dot, name, transaction count, pointer cursor), the "Add category" row ending each section, no header button, no subtext, load error with Retry; verify against the prototype and with component tests
- [x] 3.5 Build the side panel: hidden until a row is activated, name field, read-only group, 40-swatch palette plus color picker plus hex field, live preview pill, Save and Cancel, rename note, validation messages, status messages; verify with component tests for add, edit, rename, color-only change, duplicate name, invalid hex and save failure
- [x] 3.6 Add the delete flow (Delete category, confirmation naming the transaction count, Yes delete, Keep it, hidden for a new category); verify with component tests including a category with no transactions
- [x] 3.7 Verify keyboard use, accessible names for the close button and each swatch, pressed state of the selected row and swatch, and 4.5:1 text contrast, with the Playwright axe check

- [x] 3.8 Make the "+ New" category choice in `TransactionPanel`/`TransactionsPage` create the category in the Income group for an income transaction and Expenses for an expense (using the type chosen in add mode), and verify with Playwright specs for an income edit, an expense edit, a type switch and add mode

- [x] 3.9 In `TransactionPanel`, filter the category picker to the categories of the group matching the transaction's direction (the type chosen in add mode), keeping a current category from the other group; verify with Playwright specs for an expense, an income, a type switch, a current category from the other group and add mode

## 4. Tests and seed data

- [x] 4.1 Update `tests/db/test_db.py` (default list, count, groups, case-insensitive resolve of "Bills & Utilities") and add tests for the upgrade of an older database; verify `pytest tests/db` passes
- [x] 4.2 Update `tests/api/test_main.py` and the category API tests: `Home` used as a default becomes `Mortgage/Rent` and `Health` becomes `Health & Wellness`, every category create sends a `group`, and `GET /categories` is checked for the eighteen defaults with groups; verify `pytest tests/api` passes
- [x] 4.3 Update `ui/e2e/seed.py` (`Home`, `Health`, `Bills & Utilities`, and `Income` used as a category) to the new defaults, add a Playwright test for the Categories page (add, rename, recolor, delete), and verify the Playwright tests pass

## 5. Verification

- [x] 5.1 Run the full test suite and `openspec validate update-default-categories`, and verify both succeed
