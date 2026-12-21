## Context

`api/db.py` seeds `DEFAULT_CATEGORIES` on every connection with `INSERT OR IGNORE`, then adds every category already used by a transaction. Category rows are never changed or removed by seeding, and a transaction keeps its stored category string if the list changes (see the persistence spec). The `categories` table has only `name` and `color`. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- A group on every category, returned by the list endpoint and required by the create endpoint.
- New databases hold exactly the eighteen new defaults.
- Existing databases gain the new defaults and the group column, and have the five original defaults that changed migrated, with no other data lost.
- A Settings → Categories page where the user adds, renames, recolors and deletes categories, backed by new update and delete endpoints.

**Non-Goals:**
- Migrating categories other than the five original defaults, or recategorizing transactions beyond what the migration says.
- Moving a category between groups: the group is fixed once a category exists.
- Choosing where a deleted category's transactions go: they become uncategorized.
- Reordering categories, or hiding rather than deleting them.
- Tying a category's group to a transaction's `transaction_type`; a transaction may use a category from either group.
- Showing groups on the Transactions page; only the new Categories page shows them.

## Decisions

- **Group is a fixed two-value field on the category.** The `categories` table gets a `category_group` column, `NOT NULL`, limited to `Income` or `Expenses`. The API calls it `group`. Alternative: a separate groups table. Rejected because the set is fixed and has no other attributes.
- **`group` is required on create.** `POST /categories` responds 422 for a missing or other value, with the value matched exactly (`Income`, `Expenses`). This breaks clients that send only `name` and `color`; the only known client is the UI, which does not create categories yet.
- **Names stay unique across groups.** A category name is unique ignoring case over the whole list, so `Bonus` cannot be both an income and an expense category. Alternative: unique per group. Rejected because transactions store only the category name, so two same-named categories would be ambiguous.
- **Existing rows get Expenses.** Adding the column to an older database uses a default of `Expenses`, which is also the group for categories added from stored transactions (such as `Gifts`). The user said old data is not a concern, so no finer mapping is tried. Seeding never changes the group of a category already present, so an older custom `Bonus` stays under Expenses and the Income default is not added over it.
- **A one-time migration of the original defaults.** Before seeding, opening a database runs a migration recorded by id in a `category_migrations` table, so it runs once per database and a category the user later creates under an old name is left alone. Mapping, matched ignoring case: `Bills & Utilities` → `Utilities`, `Health` → `Health & Wellness`, `Home` → `Mortgage/Rent`. If the target does not exist, the old row is renamed, keeping the user's color, and its transactions (deleted ones too) follow; if it exists, as when an earlier version of this change already added it, the transactions move to it and the old row is removed. `Income` and `Transfer` are deleted and their transactions get no category, as `DELETE /categories/{name}` does. Each step is one database transaction, shared with recording the migration, so a failure leaves the database as it was. Seeding then adds any default not yet given, so a migrated target is recorded and never added twice. Alternative: leave old rows for the user to clean up (the first version of this design). Rejected: the user wanted existing databases to follow the new defaults. A user's own category that happens to be named `Home`, `Health`, `Income` and so on is treated as the default, since the two cannot be told apart.
- **Colors.** "Utilities" keeps `#7a6a4f` and "Mortgage/Rent" keeps `#b5832d`. "Health & Wellness" keeps Health's `#2f9e9a`. New Expenses colors: "Gas" `#c8553d`, "Medical" `#b8444f`, "Miscellaneous" `#8a8f98`, "Alcohol & Bars" `#8c3b5e`, "Auto" `#5a6b7d`, "Streaming" `#7e57c2`. Income defaults: "Paycheck" `#2f6b2f` (the old Income color), "Bonus" `#4f9a5a`, "Stock Plan" `#1f7a6d`. None repeat another default.
- **Order.** The API still sorts by name ignoring case, not by group, so default order has no visible effect.

- **Category endpoints address a category by name.** `PATCH /categories/{name}` and `DELETE /categories/{name}` use a Starlette `path` converter, because names such as `Mortgage/Rent` contain `/`; the UI URL-encodes the name. Alternative: a numeric id. Rejected because categories have no id column and transactions reference them by name.
- **Rename and delete are one database transaction.** The category row and every transaction row that uses it (deleted ones too) are updated together with a case-insensitive match, so a failure leaves nothing half-changed. Delete sets `transactions.category` to `NULL`, which is how a transaction is uncategorized.
- **Defaults are seeded once.** Without this, `INSERT OR IGNORE` on every open would bring back a default the user deleted or renamed. A small table, `category_defaults_seeded (name PRIMARY KEY)`, records each default as it is offered; opening inserts only defaults not recorded, then records them. On an older database the first open records every default, inserting those not already present. Alternative: seed only into a brand-new database. Rejected because existing databases must still gain the new defaults.
- **`transaction_count` counts active transactions only**, to match what the user sees on the Transactions page, though rename and delete also change deleted transactions so a restored one is consistent.
- **The group cannot be changed.** `PATCH` rejects `group` with 422, and the editor shows the group as text. This keeps income and expense categories from being mixed up after transactions are assigned.
- **Page structure.** The page is `#settings/categories`, with `Route` extended by `'settings/categories'`. The sidebar gets a non-link "Settings" heading and an indented Categories link beneath it, built from the existing sidebar components. Alternative: a collapsible Settings menu. Rejected for now: one subsection does not need it.
- **Editor is a side panel**, not inline, agreed from the prototype. It is hidden until a row or an "Add category" row is activated; no hint text is shown, and a pointer cursor is the only cue. Color uses the 40-swatch palette, the browser color picker and a hex field, all editing one color.
- **Picker creates in the transaction's group.** `group` is required on create, so the "+ New" choice in the Transactions panel passes one: Income when the transaction's direction is income, otherwise Expenses. The direction is the one the panel shows (`direction()`: the type, else the sign of the amount), and in add mode the type chosen in the form. Alternative: always Expenses. Rejected because income transactions would pile up expense categories.
- **The picker filters by the transaction's group.** The transaction panel's picker shows the categories whose group matches `groupOf(direction)`, so expense transactions no longer offer `Paycheck`, `Bonus` and the like. A current category from the other group is still listed so it can be seen and cleared. The bulk "Set category" menu and the filter keep listing every category, because a bulk selection can mix directions and a filter should find any category. Alternative: group the pills under Income and Expenses headings. Rejected as noisier for the common case.
- **Prototype.** The agreed design is the artifact "Cheddar Settings: Categories page prototype" (https://claude.ai/artifact/5vw33aNrWgiHdKULaDxBLZ). Where it differs from the spec, the spec wins.

## Risks / Trade-offs

- [The migration uncategorizes every transaction in `Income` and `Transfer`, and cannot be undone] → Accepted by the user. The migration runs once, and transactions can be recategorized afterwards.
- [A user's own category named `Home`, `Health` or `Income` is migrated or deleted too] → Accepted; the migration cannot tell it from the original default.
- [A rename or delete changes many transactions at once and cannot be undone] → The delete confirmation states how many transactions become uncategorized, and the rename note states how many are renamed.
- [A category deleted by mistake loses its link to its transactions] → Accepted; they become uncategorized, not deleted, and can be recategorized.
- [Required `group` breaks existing create calls] → Accepted; see above. Tests that create categories are updated.
- [A name clash with an existing custom category, such as `Bonus`, leaves the Income default missing] → Accepted; the existing category wins, as with every other default.
- [Tests and e2e data that rely on "Home", "Health" or "Bills & Utilities" as defaults fail] → Update them to the new names as part of the change.
