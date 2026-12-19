## Why

The UI is styled with ~140 lines of hand-written CSS and a pill-shaped top navigation. Every new screen (Dashboard, Transactions) would re-invent buttons, inputs, tables and navigation. Adopting a component library (shadcn/ui) and a sidebar gives the app a consistent, accessible foundation to build those screens on, and a navigation pattern that scales past three links.

## What Changes

- Add Tailwind CSS v4 and shadcn/ui to `ui/` (`components.json`, `@/` import alias, `src/components/ui/`).
- Replace the top header and pill navigation with a sidebar: logo and wordmark, Dashboard / Transactions / Investments entries with icons, Investments marked as the current page. On desktop it can collapse to an icon rail; on small screens it is an off-canvas sheet opened from a trigger button.
- Migrate existing hand-rolled UI to shadcn components: cards, buttons, text input, time-range selector (toggle group), collapsible account rows, positions table, allocation bars, loading skeleton and the rename confirmation toast.
- Keep the cheddar look: map the existing cream / cheddar-yellow / dark-brown tokens onto shadcn's semantic theme variables so colors do not change.
- Replace DM Sans and Fraunces with Geist Sans (and Geist Mono), self-hosted via npm instead of Google Fonts.
- Dashboard and Transactions entries remain placeholder links; no router is added.
- No API, data, chart-computation or rename-behavior changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-app`: the scaffold now includes Tailwind CSS and shadcn/ui configuration, and the app's typeface is Geist.
- `ui-investments`: the page layout requirement changes from a header with a navigation list to a sidebar; accessibility requirements now cover the sidebar and its controls.

## Impact

- Code: `ui/src/App.tsx`, `ui/src/main.tsx`, `ui/src/index.css`, `ui/src/components/*`, new `ui/src/components/ui/*`, `ui/src/lib/utils.ts`.
- Config: `ui/package.json` (+ lockfile), `ui/vite.config.ts`, `ui/tsconfig*.json`, `ui/index.html`, `ui/.oxlintrc.json`, new `ui/components.json`.
- Dependencies: `tailwindcss`, `@tailwindcss/vite`, `radix-ui`, `lucide-react`, `sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`.
- Docker build (`npm ci` + `npm run build`) must keep working; no backend impact.
