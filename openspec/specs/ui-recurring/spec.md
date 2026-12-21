# ui-recurring Specification

## Purpose
Shows a user which recurring transactions are expected in a month and whether each one arrived on time, is late, or is still pending, so missed bills and paychecks are easy to spot.

## Requirements

### Requirement: Recurring page
The UI SHALL provide a Recurring page, shown at `#recurring`, with the heading "Recurring". It SHALL show the month's occurrences from `GET /recurring?month=YYYY-MM` for the current month when it opens, a Calendar and List view choice with Calendar selected by default, summary cards, and a detail card. The view choice SHALL be two buttons that report which one is pressed. The page SHALL read the current date from the `today` value the API returns, not from the browser's clock, so the highlighted day and the statuses agree.

#### Scenario: Opens on the current month in calendar view
- **WHEN** a user opens the Recurring page
- **THEN** the calendar for the current month is shown, with the Calendar button pressed, and the day equal to the API's `today` is highlighted

#### Scenario: Switch to the list
- **WHEN** a user presses List
- **THEN** the month's occurrences are shown as a list, List is pressed, and the summary cards and detail card stay

### Requirement: Month navigation
The page SHALL show the month and year as a heading with Previous month and Next month buttons and a Today button. Previous and next SHALL move one month and load that month's occurrences. Today SHALL return to the current month. Moving months SHALL keep the selected occurrence if it is still in the shown month, and otherwise clear the selection.

#### Scenario: Next month
- **WHEN** a user presses Next month while December 2026 is shown
- **THEN** January 2027 is shown and its occurrences are loaded

#### Scenario: Return to today
- **WHEN** a user has moved to another month and presses Today
- **THEN** the current month is shown again

#### Scenario: Past month with history
- **WHEN** a user moves to a past month in which a recurring bill was paid
- **THEN** its occurrence is shown with the status the API gives it

### Requirement: Summary cards
The page SHALL show four cards: On time, Late and Pending, each with the month's count from the API's `summary`, and Expected this month, showing the `expected_out` total as a currency value with the `expected_in` total beneath it as "<amount> in". The cards SHALL update when the month changes.

#### Scenario: Counts
- **WHEN** the API reports one on-time, one late and three pending occurrences
- **THEN** the cards show 1, 1 and 3

#### Scenario: Expected totals
- **WHEN** the API reports `expected_out` `2552.50` and `expected_in` `6400`
- **THEN** the fourth card shows `$2,552.50` with `$6,400 in` beneath it

### Requirement: Occurrence status display
Every occurrence SHALL be shown with its status as an icon and as text, never by color alone: on time with a check, late with an alert, and pending with a clock and a dashed outline. Each status SHALL also have its own color, with text that has enough contrast against its background. Occurrence labels SHALL use the merchant. An amount SHALL be shown as a currency value with a plus sign for income and a minus sign for expense, using the direction given by the occurrence's `transaction_type`.

#### Scenario: On time
- **WHEN** an occurrence has status `on_time`
- **THEN** it shows a check icon and the words "On time"

#### Scenario: Late
- **WHEN** an occurrence has status `late`
- **THEN** it shows an alert icon and the word "Late"

#### Scenario: Pending
- **WHEN** an occurrence has status `pending`
- **THEN** it shows a clock icon, a dashed outline and the word "Pending"

### Requirement: Calendar view
The calendar SHALL be a grid of weeks starting on Sunday, with the days of the month and, in the first and last weeks, dimmed days from the neighbouring months. Each day SHALL list its occurrences as chips, each a button showing the status icon and the merchant, truncated if long. A chip's accessible name SHALL give the merchant, the date and the status. The day equal to today SHALL be highlighted with its number emphasized. Activating a chip SHALL select that occurrence, mark the chip as selected, and show it in the detail card. On narrow screens the grid SHALL scroll horizontally instead of shrinking its cells.

#### Scenario: Chips on their day
- **WHEN** the API returns an occurrence expected on 2026-12-15
- **THEN** a chip for it appears in the cell for December 15 only

#### Scenario: Select a chip
- **WHEN** a user activates a chip
- **THEN** the chip is marked as selected and the detail card shows that occurrence

#### Scenario: Several on one day
- **WHEN** two occurrences are expected on the same day
- **THEN** both chips are shown in that day's cell

#### Scenario: Chip name
- **WHEN** a screen reader reaches the chip for Allstate Auto on 2026-12-15 with status late
- **THEN** it is announced with the merchant, the date and "late"

### Requirement: List view
The list SHALL show one row for each occurrence of the month, ordered by expected date, each a button with the short date, the merchant, the signed amount and the status badge. Activating a row SHALL select it as a chip does and mark it as selected.

#### Scenario: Order
- **WHEN** occurrences are expected on December 14 and December 1
- **THEN** the December 1 row comes first

#### Scenario: Select a row
- **WHEN** a user activates a row
- **THEN** the row is marked selected and the detail card shows it

### Requirement: Occurrence detail
The detail card SHALL show the selected occurrence's merchant, its schedule in words (for example "Monthly on the 15th", "Every 3 weeks on Mondays" or "Monthly on the 4th Thursday"), its signed amount, a status badge, and the rows Expected (the expected date), Posted (the posted date, "—" for an occurrence still to come, or "Not found" when nothing matched) and Account. For a late occurrence the badge SHALL give how many days late it is, counted from the posted date or, when nothing matched, from today. For a pending occurrence whose date has not passed it SHALL say "Upcoming". The card SHALL offer "Edit recurrence", which opens the recurring transaction in the Transactions page, and, when a transaction matched, "View transaction", which opens the matched transaction there. The card SHALL have a close button named "Close details" that clears the selection and pressing Escape SHALL do the same, unless the user is typing in a field. With nothing selected the detail card SHALL NOT be shown, and the calendar or list SHALL use the full width.

#### Scenario: Matched and on time
- **WHEN** an occurrence expected 2026-12-05 matched a transaction posted that day
- **THEN** the card shows Expected and Posted both as Dec 5, the badge says "On time", and "View transaction" is offered

#### Scenario: Posted late
- **WHEN** an occurrence expected 2026-12-18 matched a transaction posted 2026-12-23
- **THEN** the badge says "Late · 5 days" and Posted shows Dec 23

#### Scenario: Nothing found
- **WHEN** an occurrence expected 2026-12-15 has no match and today is 2026-12-21
- **THEN** the badge says "Late · 6 days", Posted shows "Not found" and "View transaction" is not offered

#### Scenario: Upcoming
- **WHEN** an occurrence is expected after today
- **THEN** the badge says "Pending · Upcoming" and Posted shows "—"

#### Scenario: Edit recurrence
- **WHEN** a user activates "Edit recurrence"
- **THEN** the Transactions page is shown with the recurring transaction open in the detail panel

#### Scenario: Escape closes the card
- **WHEN** a user presses Escape while an occurrence is selected
- **THEN** the card is hidden and the selection is cleared

#### Scenario: Close the card
- **WHEN** a user activates "Close details"
- **THEN** the card is hidden and no chip or row is marked selected

#### Scenario: Nothing selected
- **WHEN** no occurrence is selected
- **THEN** no detail card is shown and the calendar or list uses the full width

### Requirement: Loading, empty and error states
While a month loads the page SHALL show placeholder cards and a placeholder calendar. When the API returns no occurrences for the month, and the user has no recurring transactions at all, the page SHALL show an empty state explaining how to make one, with a "Go to Transactions" link. When the month has no occurrences but the user has recurring transactions in other months, the calendar and cards SHALL show with zero counts and no chips. When the request fails the page SHALL show an error message with a Retry button, keeping any month already shown.

#### Scenario: Loading
- **WHEN** the occurrences for a month are loading
- **THEN** placeholders are shown in place of the cards and calendar

#### Scenario: No recurring transactions at all
- **WHEN** the API returns no occurrences for the current month and no other month has any
- **THEN** the empty state is shown with a "Go to Transactions" link and no calendar

#### Scenario: Empty month
- **WHEN** a month has no occurrences but another month does
- **THEN** the calendar is shown with no chips and the cards show zero counts

#### Scenario: Request fails
- **WHEN** the occurrences request fails
- **THEN** an error message and a Retry button are shown, and Retry loads the month again

### Requirement: Accessibility of the Recurring page
The page SHALL be usable by keyboard: view buttons, month buttons, chips, rows and detail buttons SHALL be real buttons in a sensible tab order with a visible focus ring. The month buttons SHALL have the accessible names "Previous month" and "Next month". Status SHALL be available to assistive technology as text. Decorative icons SHALL be hidden from assistive technology. The calendar SHALL have an accessible name that includes the month shown.

#### Scenario: Keyboard use
- **WHEN** a user tabs through the page and presses Enter on a chip
- **THEN** the chip is selected and the detail card shows it

#### Scenario: Month button names
- **WHEN** a screen reader reaches the month buttons
- **THEN** they are announced as "Previous month" and "Next month"
