## 1. Data and helpers

- [x] 1.1 Add `pinned_fields` and `applied_rules` to `Transaction` in `ui/src/lib/transactions.ts` and the test fixture, and add `draftFromTransaction`, `editedFields` and `fieldsText` to `ui/src/lib/rules.ts`; verify `rules.test.ts` for the prefilled draft (renamed merchant only when it differs, cleared fields left out, reviewed offered but off), the review-only and split rules for showing the card, and the wording

## 2. Panel

- [x] 2.1 Add the "Create rule" card and the "Set by rule" note to `EditPanel`, and a `CreateRuleView` that shows the prefilled `RuleForm` with Create rule and Cancel, sends `from_transaction_id`, shows the message with a "View rules" action and calls `onRuleCreated`; verify component tests in `TransactionPanel.test.tsx` for the card (fields named, hidden for review-only and splits), the view (prefilled, preview request with the id, create, cancel, failure) and the note

## 3. Pages

- [x] 3.1 Pass `onRuleCreated` (the hook's `reloadTransactions`) from `TransactionsPage` and `DashboardPage` to `EditPanel`; verify a `TransactionsPage` component test that the list is loaded again after a rule is created (the Dashboard passes the same hook function)

## 4. End to end and checks

- [x] 4.1 Add Playwright specs: edit a transaction, see the card, create a rule from it, and see past matches changed and the note in the panel; extend the accessibility spec with the card and view; verify they pass against the seeded API
- [x] 4.2 Run `npm run lint`, `npm run build`, the unit and component tests, the Playwright specs, and `openspec validate create-rule-from-edit`; verify all pass

## 5. Rules overwrite hand edits

- [x] 5.1 Replace the line in `CreateRuleView.tsx` ("Rules never change fields you edited yourself") with one saying the rule overwrites those fields on every matching transaction, including hand-edited ones; verify the `TransactionPanel.test.tsx` create-rule tests show the line and the preview without a skipped line, and an e2e spec expecting it, then run lint, build, tests and `openspec validate create-rule-from-edit`; verify all pass
- [x] 5.2 Stop sending `from_transaction_id` from `CreateRuleView` and drop the `fromTransactionId` prop and preview field from `RuleForm`, `createRule` and `previewRule`; verify the component tests, then run lint, build, tests, the Playwright specs and `openspec validate create-rule-from-edit`; verify all pass
