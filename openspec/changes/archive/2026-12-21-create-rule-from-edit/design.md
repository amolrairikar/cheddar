## Context

`EditPanel` in `TransactionPanel.tsx` edits a transaction in place through `onPatch`, and already swaps its whole content for a `SplitView` while splitting. It is hosted in a modal sheet on narrow screens and beside the table on wide ones, by `TransactionsPage` and `DashboardPage`, both through `useTransactionEditing`, which keeps the transactions in state and has `reloadTransactions`. The API (`rules-engine-api`) now returns `pinned_fields` and `applied_rules` on every transaction, and the Rules page (`rules-settings-page`) has `RuleForm`.

## Goals / Non-Goals

**Goals:**
- Make a rule from a transaction's edits in a few clicks, without interrupting editing.
- Show what a rule did to a transaction.

**Non-Goals:**
- A "reset to rule" for a pinned field.
- Showing rules in the transaction table (the earlier "Rule" pill was dropped from the design; the panel note is enough).

## Decisions

**A persistent card, not a prompt after each save.** Users usually make two or three edits and then want a rule, so the card appears when the first rule-able edit is saved and stays; the plain confirmation messages stay unchanged. Which fields count comes from the server's `pinned_fields`, so the card is right after a reload and across sessions, not only for edits made since the panel opened.

**Review alone does not count.** Marking transactions reviewed is the main workflow and would show the card on nearly every transaction, so `reviewed` is ignored when deciding whether to show it. It is still offered (switched off) in the form, so a rule can mark matches reviewed on purpose.

**An in-panel view, not a modal.** The panel is itself often a modal sheet, and a dialog over a dialog traps focus awkwardly. Replacing the panel content, as `SplitView` does, needs no new component and works in both hosts. It reuses `RuleForm` unchanged.

**The prefilled draft is a pure function.** `draftFromTransaction(t)` in `lib/rules.ts` builds the `RuleDraft`: merchant contains the original merchant, and each pinned field with a value becomes a switched-on action. This is unit-tested apart from the component. The category, tags and type are taken from the transaction as shown, since those are what the user set.

**The rule takes the transaction over by matching it.** The create request is the ordinary `POST /rules`; no source transaction is named. Rules overwrite hand edits, so the prefilled rule (which matches the transaction by its original merchant) sets those fields on it like on every other match, and the preview's changed count includes edited transactions; the skipped count covers only reviewed or already-split ones for split rules. After creating, the page reloads the transactions (the backfill changed many rows, and this one is now set by the rule), via the hook's existing `reloadTransactions`, passed to the panel as `onRuleCreated`.

**The note uses `applied_rules` as given.** The server already orders rules by position and drops a rule's record for a field the user then edits, so the panel only formats the list.

## Risks / Trade-offs

- [A rule can match more than the user expects (a loose merchant text)] → the form is editable and the preview states the counts and samples before saving.
- [Reloading all transactions after creating a rule] → the list is already loaded this way after sync and undo; fine at this scale.
- [The card shows for every edited transaction] → it is one compact card, and has no dismiss in v1.
