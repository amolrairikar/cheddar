## Why

The rules engine (`rules-engine-api`) has no interface: a user cannot see which rules exist, create one without calling the API, or change their order. A Rules page under Settings makes rules visible and editable, and its rule form is the one the "Create rule" card on a transaction reuses in `create-rule-from-edit`.

## What Changes

- Add a Rules page at `#settings/rules`, with a Rules link under Settings in the sidebar, in the Cheddar look of the Categories page: an ordered list of rules and a side panel that opens beside it.
  - Each row shows its position, name, a one-line summary of its conditions and actions, how many transactions it matches, an on/off switch, and move up and move down buttons.
  - Rows end with a "New rule" row. Selecting a row, or that one, opens the rule editor.
- Add the rule editor panel: name, condition rows (merchant, amount, account, type), either field actions (category, merchant, tags, type, reviewed, notes, each switched on or off) or a split into parts by percent with an optional remainder, a live preview of what the rule would do, and Save, Cancel and Delete.
  - Delete asks whether to undo what the rule changed or keep it.
- Moving a rule up or down, switching it on or off, saving and deleting send the matching rules API request and show what changed.
- The rule form is a shared component so that `create-rule-from-edit` can reuse it.

Not in this change: dragging rows to reorder (the buttons are the keyboard-accessible way; dragging would need a new dependency) and the "Create rule" card on a transaction.

## Capabilities

### New Capabilities

- `ui-settings-rules`: the Rules page, its list, the rule editor and the live preview.

### Modified Capabilities

- `ui-app`: a `#settings/rules` route and a Rules link under Settings.

## Impact

- Code: `ui/src/lib/route.ts`, `ui/src/App.tsx`, `ui/src/components/AppSidebar.tsx`; new `ui/src/lib/rules.ts`, `ui/src/components/RulesPage.tsx`, `RuleEditor.tsx` and `RuleForm.tsx`; tests under `ui/src` and `ui/e2e`.
- API: uses the endpoints from `rules-engine-api`; none added. No new dependencies.
- Design mock: https://claude.ai/artifact/SbdSUbC8RCTwRhGnbWJEQb
