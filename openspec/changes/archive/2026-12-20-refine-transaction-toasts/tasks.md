## 1. Sync notice close control

- [x] 1.1 Restyle the close button in `ui/src/components/ui/sonner.tsx` so it sits inside the notice on the right, with no overflow past its edges
- [x] 1.2 Give the close button the same muted hover background as the other buttons
- [x] 1.3 Check the notice text does not collide with the control

## 2. Review toggle notices

- [x] 2.1 Add a silent option to `patchOne` in `TransactionsPage.tsx` that skips the success notice but keeps the error notice
- [x] 2.2 Use it in `setReviewed` and `markReviewed`; leave bulk review unchanged

## 3. Tests

- [x] 3.1 Update the e2e test "Undo of a review makes the row need review again" in `ui/e2e/transactions-edit.spec.ts` (use bulk review for undo, or remove)
- [x] 3.2 Add e2e checks that a single toggle shows no notice and that the sync notice's close button is inside the notice bounds
- [x] 3.3 Run lint, type-check and the Playwright suite
