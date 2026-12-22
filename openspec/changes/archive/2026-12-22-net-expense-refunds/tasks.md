## 1. Signed values

- [x] 1.1 Make `signedValue` and `formatSigned` in `ui/src/lib/transactions.ts` keep the sign of expense amounts; verify unit tests cover refund, purchase and income, including amount sort and day nets
- [x] 1.2 Color amounts by signed value in the table, panel heading, review card and category drawer; verify component tests show a refund as `+$X` in green

## 2. Editing

- [x] 2.1 Keep a refund positive when its amount is edited; verify a panel test sends a positive `amount`
- [x] 2.2 Sign split parts from the original in the split view; verify tests for splitting a refund, a purchase and an income transaction

## 3. Dashboard

- [x] 3.1 Net refunds in daily spend and cash flow (`lib/dashboard.ts`), including chart axes and tooltip signs below zero; verify unit and card tests
- [x] 3.2 Net top categories and drop non-positive ones; verify unit tests for shares and a fully reimbursed category

## 4. Reports

- [x] 4.1 Net category totals, drop non-positive ones and compute drawer metrics per the spec (`lib/reports.ts`); verify unit tests
- [x] 4.2 Net the cash flow months and make net-refunded categories Sankey sources; verify unit tests that flows into and out of "Income" balance

## 5. Verification

- [x] 5.1 Add an end-to-end test that switches a reimbursement to Expense and checks the row and Dashboard spend; verify unit, lint, build and Playwright suites pass
