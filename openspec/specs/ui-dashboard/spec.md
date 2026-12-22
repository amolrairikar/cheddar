# ui-dashboard Specification

## Purpose

Gives a user an at-a-glance view of the current month: spending against expected income, comparison with last month, transactions waiting for review, top spending categories and daily cash flow, so they can see how the month is going without opening each page.

## Requirements

### Requirement: Dashboard page
The UI SHALL provide a Dashboard page, shown at `#dashboard`, with the heading "Dashboard" and six cards in a grid of two columns and three rows on wide screens and one column on narrow screens, in this order: Monthly spending, This month vs. last month, Transactions to review, Top spending categories, Cash flow and an empty reserved card. The page SHALL show the current month, taking "today" from the `today` field of `GET /recurring`, so it agrees with the Recurring page. It SHALL load the month's and the previous month's transactions, the month's recurring summary and the categories when it opens.

#### Scenario: Opens with six cards
- **WHEN** a user opens `#dashboard`
- **THEN** the heading "Dashboard" and the cards Monthly spending, This month vs. last month, Transactions to review, Top spending categories and Cash flow are shown, followed by an empty reserved card

#### Scenario: Narrow screen
- **WHEN** the window is narrower than two cards can fit
- **THEN** the cards are stacked in one column in the same order

#### Scenario: Loading
- **WHEN** the data is still loading
- **THEN** each card shows a placeholder of its final size and the layout does not shift when the data arrives

#### Scenario: Load failure
- **WHEN** a request fails
- **THEN** the page shows an error with a Retry button, and the last data shown stays visible if there was any

### Requirement: Monthly spending card
The Monthly spending card SHALL show the month's cumulative spend by day, from the first of the month through today, as a line chart. Spend SHALL be the net of active Expense transactions dated on or before each day of the month: negative amounts add to it and refunds (positive amounts) reduce it. The chart's axis SHALL cover the spend when it is below zero. The card SHALL show the spend so far as a large figure with the text "spent of <amount> expected this month", where the expected income is `summary.expected_in` from `GET /recurring` for the month. The chart SHALL show a dotted horizontal line at the expected income with a label, and a dashed pace line rising in a straight line from zero to the expected income over the days of the month, so that pace on day D of N days is the expected income times D divided by N. Each segment of the spend line SHALL be colored by the ratio of cumulative spend to pace on that day: green at or below 1, amber above 1 and up to 1.1, and red above 1.1. Hovering or tapping a day SHALL show a tooltip with the date, the spend, the pace and the difference as text ("$50 over pace" or "$50 under pace"), and SHALL mark that day on the chart. The tooltip SHALL be hidden when the pointer leaves the chart. When the month has no expected income, the pace and expected-income lines SHALL be omitted, the spend line SHALL be a single neutral color and the figure's text SHALL read "spent, no income expected this month".

#### Scenario: Under pace
- **WHEN** the expected income is $9,300 for a 31-day month and the spend on day 21 is $5,100
- **THEN** the figure reads "$5,100 spent of $9,300 expected this month", the pace on day 21 is $6,300 and the spend line on that day is green

#### Scenario: Slightly over pace
- **WHEN** the spend on a day is 5% above that day's pace
- **THEN** the spend line's segment ending on that day is amber

#### Scenario: Well over pace
- **WHEN** the spend on a day is 15% above that day's pace
- **THEN** the spend line's segment ending on that day is red

#### Scenario: Tooltip
- **WHEN** a user hovers day 21 with a spend of $6,350 and a pace of $6,300
- **THEN** a tooltip shows "Dec 21", "Spent $6,350", "Pace $6,300" and "$50 over pace"

#### Scenario: Future days
- **WHEN** a user hovers a day after today
- **THEN** the tooltip shows that day's pace and no spend, and the spend line does not extend past today

#### Scenario: Deleted and income transactions ignored
- **WHEN** a deleted expense and an income transaction fall in the month
- **THEN** neither changes the spend

#### Scenario: No expected income
- **WHEN** the month's `expected_in` is 0
- **THEN** no pace line is drawn and the spend line is one neutral color

#### Scenario: Reimbursement reduces spend
- **WHEN** the month has a `-120.00` dinner and a `50.00` Expense reimbursement
- **THEN** the spend is $70

### Requirement: Month comparison card
The This month vs. last month card SHALL show two cumulative spend lines on a shared day-of-month axis: the current month through today and the previous month for all of its days. Spend SHALL be computed as for the Monthly spending card. The card SHALL show the current spend so far as a large figure with the text "spent vs. <amount> by <previous month abbreviation> <today's day>", where the amount is the previous month's cumulative spend through the same day of the month, or through its last day when it has fewer days. The lines SHALL differ in color and the previous month's final total SHALL be labelled at the end of its line. Hovering or tapping a day SHALL show a tooltip with two lines, "<Month> <day>: <amount>" for each month, with a dash for a month that has no such day or has not reached it.

#### Scenario: Header figure
- **WHEN** today is December 21 and November's spend through November 21 was $5,082
- **THEN** the card shows the December spend so far and the text "spent vs. $5,082 by Nov 21"

#### Scenario: Tooltip
- **WHEN** a user hovers day 14
- **THEN** the tooltip shows "Dec 14: <amount>" and "Nov 14: <amount>"

#### Scenario: Day the previous month lacks
- **WHEN** a user hovers day 31 and the previous month has 30 days
- **THEN** the previous month's line of the tooltip shows a dash

#### Scenario: Day not reached
- **WHEN** a user hovers a day after today
- **THEN** the current month's line of the tooltip shows a dash

### Requirement: Transactions to review card
The Transactions to review card SHALL list the five most recent active transactions that have not been reviewed, newest date first and, within a date, newest first, each as a button showing a yellow outlined dot, the merchant with a small "Review" label, the date, account name and category (or "Uncategorized"), and the signed amount, with income in the gain color. Beneath the card's title it SHALL show the count of all unreviewed active transactions as "<N> not yet reviewed". A "View all" link at the top right SHALL go to `#transactions?tab=review`. Activating a row SHALL open the Edit Transaction panel for that transaction over the Dashboard without leaving the page. When all transactions are reviewed, the card SHALL show "Every transaction has been reviewed."

#### Scenario: Most recent five
- **WHEN** 12 transactions are unreviewed
- **THEN** the five with the latest dates are listed and the card reads "12 not yet reviewed"

#### Scenario: View all
- **WHEN** a user activates "View all"
- **THEN** the Transactions page is shown on its Needs review tab

#### Scenario: Open the edit panel
- **WHEN** a user activates a row
- **THEN** the Edit Transaction panel for that transaction opens, the address stays `#dashboard`, and the panel can be closed with its close control or Escape

#### Scenario: Mark reviewed
- **WHEN** a user marks the open transaction reviewed in the panel
- **THEN** the panel closes, the transaction leaves the list, the next unreviewed transaction takes its place and the count drops by one

#### Scenario: Delete
- **WHEN** a user deletes the open transaction in the panel
- **THEN** the panel closes and the transaction leaves the list and the count

#### Scenario: Change category
- **WHEN** a user chooses a category in the panel
- **THEN** the change is saved and the row's category text updates, and the transaction stays in the list until it is reviewed

#### Scenario: Nothing to review
- **WHEN** every transaction has been reviewed
- **THEN** the card shows "Every transaction has been reviewed." and the "View all" link is still shown

### Requirement: Edit panel on the Dashboard
The Edit Transaction panel opened from the Dashboard SHALL have the same fields, controls, saving behavior, error messages and undo notifications as the detail panel on the Transactions page. After any change, the Dashboard's cards SHALL reflect the edited transaction.

#### Scenario: Same behavior as Transactions
- **WHEN** a user edits an amount in the panel on the Dashboard
- **THEN** it is saved when the field loses focus, an invalid amount is not saved and shows the same error, and the spend figures of the cards update

### Requirement: Top spending categories card
The Top spending categories card SHALL show a horizontal bar chart of the five categories with the largest spend in the current month through today, largest first, using the same spend definition as the Monthly spending card, netted per category. A category whose net spend is zero or less SHALL NOT be shown. Expense transactions without a category SHALL be grouped as "Uncategorized". Each bar SHALL be labelled with the category name at its left and its amount at its right, SHALL start at a common baseline, and SHALL be scaled so the largest bar fills most of the available width. A bar SHALL use its category's color, or a neutral color when the category has none. Hovering a bar SHALL dim the other bars and show a tooltip with the category, its amount and its share of the spend of all categories with positive net spend. When fewer than five categories have spend, only those SHALL be shown, and when there is none the card SHALL read "No spending yet this month".

#### Scenario: Five largest
- **WHEN** seven categories have spend this month
- **THEN** the five largest are shown in descending order

#### Scenario: Uncategorized
- **WHEN** expense transactions without a category total more than any categorized spend
- **THEN** "Uncategorized" is the first bar

#### Scenario: Tooltip
- **WHEN** a user hovers the Dining bar and Dining is 21% of the month's spend
- **THEN** the tooltip shows "Dining", its amount and "21% of December spend"

#### Scenario: No spending
- **WHEN** no expense falls in the month so far
- **THEN** the card reads "No spending yet this month" and shows no bars

#### Scenario: Refund nets against its category
- **WHEN** Dining has $120 of purchases and a $50 refund this month
- **THEN** the Dining bar shows $70

#### Scenario: Fully reimbursed category
- **WHEN** a category's refunds equal or exceed its purchases this month
- **THEN** it has no bar

### Requirement: Cash flow card
The Cash flow card SHALL show a waterfall chart of the month's daily cash flow from the first of the month through today. For each day, income SHALL be the total of active Income transactions and expenses the net of active Expense transactions dated that day, with refunds (positive amounts) reducing them; when a day's refunds exceed its purchases, the tooltip SHALL show the day's expenses as a positive amount. Each day SHALL have one bar floating from the previous day's running net total to that day's running net total, where the running total starts at zero on the first of the month. A bar SHALL be green when the day's net is positive or zero and red when it is negative, and thin connector lines SHALL join consecutive bars. The chart SHALL show a labelled zero line and an axis that covers the lowest and highest running totals. Hovering a day SHALL dim the other bars and show a tooltip with the date, that day's income, that day's expenses and the running total. The chart SHALL NOT show a separate total bar.

#### Scenario: Payday
- **WHEN** a $2,850 paycheck and $211 of expenses are dated on the 17th and the running total before it is $1,000
- **THEN** the 17th's bar goes from $1,000 up to $3,639 and is green

#### Scenario: Net negative day
- **WHEN** a day has $90 of expenses and no income
- **THEN** its bar goes down by $90 from the previous running total and is red

#### Scenario: Tooltip
- **WHEN** a user hovers the 17th in the example above
- **THEN** the tooltip shows "Dec 17", "Income +$2,850", "Expenses -$211" and "Cumulative +$3,639"

#### Scenario: Negative running total
- **WHEN** expenses on the first days exceed income
- **THEN** the bars and the axis extend below the zero line and the zero line remains labelled

#### Scenario: Refund day
- **WHEN** a day has only a $50 refund
- **THEN** its bar goes up by $50 and is green, and the tooltip shows "Expenses +$50"

### Requirement: Charts are accessible without color or a pointer
Each chart SHALL have an accessible name and a text summary of its key figures. Each chart that plots values by day SHALL also offer them as a table that is available to assistive technology, and the Top spending categories card SHALL show every category's name and amount as text, so the values can be read without hovering. Status SHALL NOT be conveyed by color alone: the over or under pace state SHALL be given as text in the Monthly spending tooltip and summary, and the direction of each cash flow bar SHALL be given as text in its tooltip and the table. Text and chart colors SHALL meet a contrast of 4.5:1 for text and 3:1 for lines and bars against their background. Interactive rows and buttons SHALL be reachable and operable by keyboard and have a touch target of at least 44 pixels in height.

#### Scenario: Screen reader summary
- **WHEN** a screen reader reaches the Monthly spending chart
- **THEN** it announces a summary such as the spend so far, the expected income and whether the spend is under, near or over pace

#### Scenario: Values without hover
- **WHEN** a user cannot hover
- **THEN** each daily chart's values are still available as a table to assistive technology, and the category names and amounts are text

#### Scenario: Automated accessibility check
- **WHEN** the automated accessibility check runs on the Dashboard
- **THEN** it reports no violations

### Requirement: Dashboard grid columns
The Dashboard SHALL arrange its cards, and their loading placeholders, in at most two columns at every screen width, and in a single column on narrow screens. It SHALL NOT add a third column on larger screens.

#### Scenario: Large screen
- **WHEN** the Dashboard is shown on a screen wide enough for three 440px cards side by side
- **THEN** the cards are shown two per row

#### Scenario: Standard wide screen
- **WHEN** the Dashboard is shown on a wide screen
- **THEN** the cards are shown two per row, in the same order as before

#### Scenario: Narrow screen
- **WHEN** the window is too narrow for two cards
- **THEN** the cards are stacked in one column in the same order

#### Scenario: Loading
- **WHEN** the data is still loading on a large screen
- **THEN** the placeholders use the same two-column layout as the loaded cards, so the layout does not shift when data arrives
