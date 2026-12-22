## 1. Routing and navigation

- [x] 1.1 Add the `settings/rules` route in `ui/src/lib/route.ts`, a Rules link under Settings in `AppSidebar.tsx` (marked current on its page) and the page in `App.tsx`; verify `route.test.ts` and `AppSidebar.test.tsx` cases for the route, the link and its current state

## 2. Rule helpers and API client

- [x] 2.1 Add `ui/src/lib/rules.ts` with the API types, the request functions (list, create, patch, delete with `keep_changes`, reorder, preview) and the draft helpers (`draftOf`, `toPayload`, `problemOf`, `summary`, patch diff); verify `rules.test.ts` for every validation reason, round trips, summaries and requests

## 3. Components

- [x] 3.1 Add `RuleForm.tsx`: name, condition rows with operators, Set fields rows with checkboxes, Split parts with remainder and total, and the debounced live preview; verify component tests for each interaction and the preview states
- [x] 3.2 Add `RuleEditor.tsx`: panel chrome, save with only changed fields, cancel, and delete with the undo, keep and keep-the-rule choices; verify component tests for create, patch, 422 and failure, and the three delete answers
- [x] 3.3 Add `RulesPage.tsx`: load, error and retry, rows with summary, count, switch, move buttons, the "New rule" row, selection and messages; verify component tests for rendering, reorder, switch, failures and the empty state

## 4. End to end and checks

- [x] 4.1 Add Playwright specs in `ui/e2e` for the Rules page (create, edit, reorder, switch, delete) and an accessibility check of the page; verify they pass against the seeded API
- [x] 4.2 Run `npm run lint`, `npm run build`, the unit and component tests, and `openspec validate rules-settings-page`; verify all pass

## 5. Rules overwrite hand edits

- [x] 5.1 Remove the caption under the "Rules" heading from `RulesPage.tsx`, change the save message and the preview to use the new `skipped` meaning (shown only when above zero, "skipped because they are reviewed or already split") and rename `skipped_pinned` to `skipped` in `lib/rules.ts`; verify updated `rules.test.ts`, `RulesPage.test.tsx` and `RuleEditor.test.tsx` (no caption, the new messages, no skipped line when zero), then run lint, build, tests and `openspec validate rules-settings-page`; verify all pass

## 6. Preview detail

- [x] 6.1 Extend `Preview` and add label and change-formatting helpers in `lib/rules.ts`; rework `PreviewBox` in `RuleForm.tsx` (summary sentence, rows with date, merchant, signed amount and before → after changes, "No change" or skip reason, "and N more"); verify `rules.test.ts`, `RuleEditor.test.tsx`, `RulesPage.test.tsx`, `TransactionPanel.test.tsx`, fixtures and `e2e/rules.spec.ts`, then run lint, build, tests and `openspec validate rules-settings-page`; verify all pass
