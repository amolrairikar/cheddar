# cheddar UI

React + TypeScript + Vite frontend for cheddar.

## Stack

- [Tailwind CSS v4](https://tailwindcss.com) via `@tailwindcss/vite`
- [shadcn/ui](https://ui.shadcn.com) components (Base UI primitives) in `src/components/ui/`
- [Recharts](https://recharts.org) for the growth chart
- Geist Sans / Geist Mono, self-hosted via `@fontsource-variable`
- Oxlint for linting, Vitest for tests

## Scripts

```sh
npm run dev      # development server
npm run build    # type-check and build the static bundle
npm run lint     # oxlint
npm test         # vitest
npm run e2e      # Playwright UI tests (see below)
```

## End-to-end tests

`e2e/` holds Playwright tests that drive the real UI in Chromium against the real API. They
cover the Transactions and Investments pages and the sidebar, following the scenarios in
`openspec/specs/ui-*`.

```sh
npm ci
npx playwright install chromium   # once
npm run e2e                       # headless; `npm run e2e:ui` for the Playwright UI
```

`playwright.config.ts` starts the API (`uv run uvicorn`, port 8100) in `e2e/.tmp/`, so its
`cheddar.db` is a throwaway file and never your real database, and Vite on port 5174. Before every
test, `e2e/seed.py` recreates that database with a fixed dataset (41 transactions in the default
range, 3 outside it, 1 soft-deleted, and two investment accounts). The browser clock is pinned to
2026-12-19 so the "last 30 days" range is stable. `POST /refresh` needs a mailbox, so the Sync
tests mock it. Failures can be inspected with `npx playwright show-trace` (traces are kept on
the first retry).

## Theme

The cheddar colors live in `src/index.css`, mapped onto shadcn's semantic variables
(`--background`, `--primary`, `--accent`, `--sidebar-*`, ...). Extra palette colors
(`--cheddar-*`, `--gain`, `--loss`) are exposed as Tailwind colors, e.g. `text-gain`,
`bg-cheddar-deep`. There is a single light theme.

## Adding shadcn components

```sh
npx shadcn@latest add <component>
```

Components are generated into `src/components/ui/` and import `cn` from `@/lib/utils`.
The `@/` alias points at `src/`. If the CLI generates `import { cn } from "cn"`, change it to
`@/lib/utils`.
