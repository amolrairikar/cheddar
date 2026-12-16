## Why

The UI is still the Vite starter page, so the investment positions the API already stores cannot be seen. An Investments page gives the first real view of the data: how total investment value has grown, and what is held in each account.

## What Changes

- Replace the starter page with an Investments page in the cheddar theme (cheddar wedge logo and wordmark, cream and cheddar-yellow palette), with a header and navigation whose Investments entry is current.
- Add a line chart of total investment value in dollars, built from every stored position snapshot. A range selector offers 3M, 6M, YTD, 1Y and All (default All). Hovering the chart shows a tooltip with the date and amount at that point. The page shows the latest total and the dollar and percent change over the selected range.
- Add a positions section that groups current positions by account in one nested view. Each account is a collapsible row showing its name, value and share of the total (no account type: the stored `account_type` is Fidelity's numeric code, not a label). Expanded rows list holdings with columns Holding, Shares, Price, Value and Allocation. There are no account tiles and no account dropdown.
- Show loading, empty (no positions stored yet) and error states.
- Let the browser UI read the API: the API allows cross-origin `GET` requests from loopback origins.
- The UI now calls the API, so the "no API calls" and "starter page" requirements no longer hold.

## Capabilities

### New Capabilities
- `ui-investments`: The Investments page: growth chart with range selector and tooltip, nested per-account positions, and the page's loading, empty and error states.

### Modified Capabilities
- `ui-app`: The default starter page and "no API calls" requirements are replaced; the UI serves the Investments page and reads the position API.
- `position-api`: Browsers on loopback origins may read `GET /positions` cross-origin.

## Impact

- `ui/src/`: new page and components, cheddar theme styles; `App.tsx`, `App.css`, `index.css` replaced; unused starter assets removed.
- `api/main.py`: CORS middleware (read-only methods, loopback origins).
- No new runtime dependencies in the UI; the chart is hand-rolled SVG.
- No database or schema change.
