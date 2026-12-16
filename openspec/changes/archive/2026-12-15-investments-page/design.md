## Context

The UI is the unchanged Vite React starter and makes no API calls (see proposal.md). `GET /positions` returns the newest snapshot per account by default, or every stored snapshot when `start_date` or `end_date` is given. Each item has `ticker`, `quantity`, `price`, `value` (decimal strings), `account`, `account_type` and `snapshot_date`. The API has no CORS handling, and in Compose the UI (port 3000) and API (port 8000) are separate loopback origins. The visual design was agreed in the mockup at https://claude.ai/artifact/EjxZaVAa6cspNnwzjW1ww3 (nested view, `Allocation` column, 3M/6M/YTD/1Y/All).

## Goals / Non-Goals

**Goals:**
- A clean, readable Investments page with the cheddar theme, matching the mockup.
- Compute chart data and all numbers in the browser from `GET /positions`, with no API change beyond CORS.

**Non-Goals:**
- Routing, other pages' content (nav entries are inert links for now), authentication, dark mode, data editing.
- Server-side aggregation of history.

## Decisions

- **One request for everything.** The UI calls `GET /positions?start_date=1970-01-01` once. This returns every snapshot; current positions are derived from it by taking each account's newest `snapshot_date`. Alternative: a second call to `GET /positions` for current holdings. Rejected because two calls can race with a refresh and disagree, and the latest snapshot is already in the history.
- **History is computed client-side.** Collect distinct snapshot dates, and for each date sum every account's most recent snapshot on or before it (carry forward), so an account that is not snapshotted every day does not make the total dip. Group by exact `snapshot_date` timestamp, then keep one point per UTC day (the last). Money is parsed to numbers for charting and display only; values are never written back. Alternative: a new `/positions/history` endpoint. Rejected for now: data volume is small, and it would widen the API surface.
- **Hand-rolled SVG chart, no dependency.** One line, one area fill, four y gridlines, four x labels, and a pointer handler that maps the pointer x to the nearest point. The tooltip is drawn inside the SVG and flips to the left of the marker near the right edge. Alternative: a chart library (Recharts or similar). Rejected: a single line chart does not justify the bundle size and theming effort.
- **Range filtering is a pure function** of `(points, range)` returning the visible points. 3M/6M/1Y count back calendar months from the latest point; YTD starts at 1 January of the latest point's year. The header change is last minus first visible point.
- **CORS in the API, not a UI proxy.** Add `CORSMiddleware` with `allow_origin_regex` for `localhost`/`127.0.0.1` on any port, methods `GET`/`HEAD`/`OPTIONS`, no credentials. The UI reads the base URL from `VITE_API_URL`, defaulting to `http://127.0.0.1:8000`. Alternative: a Vite dev proxy plus an nginx proxy in the UI image. Rejected: two proxy configs to keep in sync, and it would change the container setup; CORS is a few lines, and the API is loopback-only.
- **No account type shown.** The stored `account_type` is the Fidelity "Acct Type" code (for example `1`), not a label such as "Roth IRA", so the UI does not display it. Showing a real account type would need a source for it, such as a per-account setting, and is out of scope.
- **Components:** `InvestmentsPage` (fetch and state), `GrowthChart`, `RangeSelector`, `AccountGroup` and `PositionsTable`, plus pure helpers in `lib/` (`positions.ts`: parse, history, grouping; `format.ts`: currency and dates) so the logic is unit-testable. Theme tokens are CSS custom properties in `index.css`. Account rows are `<button aria-expanded>`; range options are `<button aria-pressed>`.
- **Theme.** Cream `#FFFBF0` ground, white cards with `#F0E6CC` borders, ink `#2B2113`, muted text `#6F624A`, cheddar `#F4B400`/`#E8A317` for fills, `#C77700` for the line. Fonts: DM Sans body, Fraunces wordmark, loaded from Google Fonts. Numbers use tabular figures.
- **Tests.** Add Vitest for the pure helpers (history carry-forward, range filtering, grouping and allocation), and an API test for the CORS headers. Vitest is a dev dependency only.

## Risks / Trade-offs

- [Large history makes the single request slow] → Acceptable for a personal app's snapshot volume; thin by day on the client, and revisit with a history endpoint if it grows.
- [Floating-point rounding in sums] → Display rounds to whole dollars (chart) or cents (table); no arithmetic result is stored.
- [Loopback-wide CORS regex lets any local page read the API] → The API already has no auth and is bound to loopback; only safe methods are allowed. Revisit when auth is added.
- [Google Fonts needs network] → System font fallbacks keep the layout usable offline.
- [YTD shows the same points as 1Y early or late in the year] → Expected, not a bug.
