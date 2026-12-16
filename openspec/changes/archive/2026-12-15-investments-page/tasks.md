## 1. API: cross-origin reads

- [x] 1.1 Add `CORSMiddleware` to `api/main.py` (loopback origin regex, methods `GET`/`HEAD`/`OPTIONS`, no credentials)
- [x] 1.2 Add tests in `tests/api/test_main.py` for an allowed loopback origin, a disallowed origin and a disallowed preflight method

## 2. UI foundation

- [x] 2.1 Add Vitest (dev dependency) and a `test` script to `ui/package.json`
- [x] 2.2 Remove the starter page, its CSS and unused starter assets; set the page title and favicon to cheddar
- [x] 2.3 Add theme tokens, base styles and font links in `ui/src/index.css` and `ui/index.html`
- [x] 2.4 Add `ui/src/lib/format.ts` (currency, date and percent formatting) with tests

## 3. Data layer

- [x] 3.1 Add `ui/src/lib/positions.ts`: types for `/positions`, fetching with `VITE_API_URL`, current positions per account, and total history with carry-forward
- [x] 3.2 Add range filtering (3M, 6M, YTD, 1Y, All) and change calculation
- [x] 3.3 Add tests for history carry-forward, range filtering (including YTD and short ranges), grouping, ordering and allocation

## 4. Components

- [x] 4.1 `GrowthChart`: SVG line and area, axes, current-point marker, hover marker and tooltip with date and amount, edge flipping, text alternative
- [x] 4.2 `RangeSelector` with `aria-pressed` buttons, default All
- [x] 4.3 `AccountGroup` and `PositionsTable`: collapsible account rows (`aria-expanded`, start expanded) with name, value, share of total (no account type), and Holding/Shares/Price/Value/Allocation columns; total row
- [x] 4.4 `InvestmentsPage`: header with logo and nav, headline total and change, loading, empty and error (with retry) states
- [x] 4.5 Make the layout responsive (header wraps; the table scrolls horizontally on narrow screens)

## 5. Verify

- [x] 5.1 Run `npm run lint`, `npm run build` and `npm test` in `ui/`, and the Python tests
- [x] 5.2 Run the stack with seeded positions and check ranges, tooltip, collapse, and the empty and error states in a browser
