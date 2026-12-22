## MODIFIED Requirements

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
