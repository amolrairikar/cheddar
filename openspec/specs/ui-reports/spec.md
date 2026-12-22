# ui-reports Specification

## Purpose

Lets a user slice their income and spending by category and see how money flows from income to expenses over recent months.

## Requirements

### Requirement: Reports page
The UI SHALL provide a Reports page with the heading "Reports" and the tabs Income, Spending and Cash Flow in that order, opening on Spending. The page SHALL have no maximum width: it SHALL keep the side padding of the other pages and grow with the window. It SHALL load the transactions and categories when it opens. All figures on the page SHALL leave out deleted transactions and transactions dated after today, where today is the browser's date. A transaction SHALL count as income or expense by its transaction type, or by the sign of its amount when it has none. A refund (an expense with a positive amount) SHALL reduce the expense totals of its category and month rather than add to them.

#### Scenario: Opens on Spending
- **WHEN** a user opens `#reports`
- **THEN** the heading and the three tabs are shown with Spending selected

#### Scenario: Loading
- **WHEN** the data is still loading
- **THEN** a placeholder is shown

#### Scenario: Load failure
- **WHEN** a request fails
- **THEN** an error with a retry button is shown

### Requirement: Category treemap
The Income and Spending tabs SHALL each show a treemap of their direction's total per category for a period chosen from Current month, Current quarter, Current year (the default) and All time. Periods are calendar periods running to today, and the choice SHALL be kept when switching between the two tabs. A category whose net total is zero or less SHALL have no tile, and shares SHALL be of the sum of the tiles. Tiles SHALL be sized in proportion to their totals and filled with the category's color, or a neutral color when it has none or the transactions are uncategorized (shown as "Uncategorized"). A tile SHALL show its name, and its amount, only when they fit in it at its on-screen size, with text that meets a 4.5:1 contrast ratio. Hovering or focusing a tile SHALL show the name, amount and share of the total. Tiles SHALL be operable from the keyboard. When the period has nothing, the tab SHALL say so in place of the chart. The treemap SHALL have no side list and no total heading, and its height SHALL be half its width, within 300 and 760 pixels.

#### Scenario: Spending by category
- **WHEN** the Spending tab shows the current year
- **THEN** there is one tile per category with expense transactions dated from January 1 through today

#### Scenario: Income tab
- **WHEN** a user selects the Income tab
- **THEN** the tiles are the categories of income transactions for the same period

#### Scenario: More labels on a wider window
- **WHEN** the window widens so that a tile has room for its name
- **THEN** the tile shows its name

#### Scenario: Tooltip
- **WHEN** a user hovers a tile
- **THEN** its category name, amount and percentage of the total are shown

#### Scenario: Empty period
- **WHEN** the current month has no income
- **THEN** the Income tab says there is no income in this period

#### Scenario: Refund in a category
- **WHEN** Travel has $500 of purchases and a $200 refund in the period
- **THEN** the Travel tile shows $300

### Requirement: Category drawer
Activating a tile SHALL open a drawer on the right for that category and direction. It SHALL show a bar chart of the totals for each of the last 12 months, the current one included and empty months shown as zero, with a dashed line at their average; the all-time number of transactions, largest transaction, average transaction and total, where the monthly totals, average and total are net of refunds, the number of transactions includes refunds, and the largest and average transaction are of purchases only, leaving refunds out; and under "Recent transactions" up to 20 of the category's transactions, newest first. The drawer SHALL NOT depend on the chosen period.

#### Scenario: Open a category
- **WHEN** a user activates the Groceries tile
- **THEN** the drawer shows the Groceries chart, metrics and recent transactions

#### Scenario: Months without transactions
- **WHEN** the category has transactions in only 3 of the last 12 months
- **THEN** all 12 months are shown and the average is the total divided by 12

#### Scenario: Close
- **WHEN** a user presses Escape or the close button
- **THEN** the drawer closes

#### Scenario: Refund in the drawer
- **WHEN** an expense category has purchases of $100 and $60 and a refund of $40
- **THEN** the drawer shows 3 transactions, largest $100, average $80 and total $120, and the refund is listed as `+$40.00` in green

### Requirement: Editing from the drawer
Activating a recent transaction SHALL replace the drawer's content with the transaction detail panel used on the other pages, with all its actions, and a Back button that returns to the category. Changes SHALL be reflected in the drawer and the charts without reloading the page.

#### Scenario: Move to another category
- **WHEN** a user changes the open transaction's category and activates Back
- **THEN** the transaction is no longer listed and the drawer's figures and the treemap reflect the move

#### Scenario: Delete
- **WHEN** a user deletes the open transaction
- **THEN** the drawer returns to the category without it

### Requirement: Cash flow chart
The Cash Flow tab SHALL offer the last 3, 6 (the default) or 12 months, the current one included, and SHALL show per month a green income bar above zero, a red expense bar below zero and a line of net cash flow (income minus expenses). Expenses SHALL be net of refunds; a month whose refunds exceed its purchases SHALL show its expense bar above zero. Hovering a month SHALL show its income, expenses and net.

#### Scenario: Six months
- **WHEN** a user opens the Cash Flow tab in December 2026
- **THEN** July through December 2026 are shown

#### Scenario: Shortfall month
- **WHEN** a month's expenses exceed its income
- **THEN** its net point is below zero

#### Scenario: Reimbursement in a month
- **WHEN** December has $1,000 of purchases, $50 of refunds and no income
- **THEN** its expenses are $950 and its net is -$950

### Requirement: Cash flow diagram
Below the chart, the Cash Flow tab SHALL show a Sankey diagram over the same months: each income category flows into an "Income" node, which flows out to each expense category, largest first, in category colors. Expense categories SHALL be net of refunds. A category whose refunds exceed its purchases over the months SHALL flow into the "Income" node as a source, by the difference, and a category netting to zero SHALL be left out. A surplus SHALL flow to "Saved", and a shortfall SHALL be fed by "From savings". Hovering or focusing a flow SHALL show its name, amount and share. On a narrow screen the diagram SHALL scroll sideways. Clicking either cash flow chart SHALL do nothing. With no transactions in the months, the tab SHALL say so in place of both charts.

#### Scenario: Surplus
- **WHEN** income is $10,000 and expenses are $7,000
- **THEN** $3,000 flows to "Saved"

#### Scenario: Shortfall
- **WHEN** income is $5,000 and expenses are $6,000
- **THEN** $1,000 flows from "From savings"

#### Scenario: Net-refunded category
- **WHEN** a category has $20 of purchases and $50 of refunds over the months
- **THEN** $30 flows from that category into "Income"

### Requirement: Text alternative for charts
Each chart on the page SHALL provide its values as a table to assistive technology.

#### Scenario: Screen reader
- **WHEN** a screen reader user reads the Spending tab
- **THEN** each category's amount and share are available as a table
