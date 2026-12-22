## Why

Every page but Reports has a width limit (1440px or 1040px), which leaves unused space on wide screens and makes pages look inconsistent.

## What Changes

- No page has a maximum width: Dashboard, Transactions, Investments, Recurring and both Settings pages grow with the window, as Reports already does.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-app`: adds the page width rule for all pages.

## Impact

`ui/src/App.tsx` and end-to-end tests.
