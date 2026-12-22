## Why

Users already correct transactions one by one (rename a merchant, pick a category, add tags). The rules engine and the Rules page exist, but turning a correction into a rule still means retyping it on the Rules page. The transaction panel should offer to make a rule from the edits just made, and should say when a rule set something on the transaction.

## What Changes

- The transaction detail panel shows a "Create rule" card once the transaction has at least one hand-made edit a rule could repeat (merchant, category, type, notes or tags; marking reviewed alone does not count), and it is not part of a split. The card names the fields changed. It stays in place while the user keeps editing, so two or three edits can be made first; edits keep their plain confirmation messages and never offer a rule.
- Activating the card opens a "Create rule" view in the panel with the Rules page's form prefilled: a name, the condition "merchant contains" the transaction's original merchant, and the action for each field edited, switched on with the transaction's values. Mark reviewed is offered but not switched on. The live preview counts the past transactions it would change, including ones the user edited by hand, since a rule overwrites them.
- Creating the rule sends the transaction's id so the rule takes over the fields it sets there. The panel then shows the rule's results, a message says how many transactions changed with a "View rules" action, and the transaction list reloads.
- The panel shows a note, such as "Set by rule “Coffee”: category and tags.", when rules set fields on the transaction, with a link to the Rules page; a rule's split is noted too.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-transactions`: the "Create rule" card and view, and the "Set by rule" note in the detail panel.

## Impact

- Code: `ui/src/components/TransactionPanel.tsx` (card, view and note), the pages that host it (`TransactionsPage.tsx`, `DashboardPage.tsx`) to reload transactions after a rule is created, `ui/src/lib/transactions.ts` (`pinned_fields`, `applied_rules` on `Transaction`), `ui/src/lib/rules.ts` (a draft made from a transaction), a new `CreateRuleView` component, test fixtures and tests.
- Reuses `RuleForm` from `rules-settings-page` and the rules API from `rules-engine-api`. No new dependencies and no API changes.
- Design mock: https://claude.ai/artifact/SbdSUbC8RCTwRhGnbWJEQb
