## Context

The `ui/` app is React 19 + Vite + TypeScript with Recharts, styled by a single hand-written `src/index.css` (cream/cheddar tokens, custom `.card`, `.row`, `.ranges`, `.toast` classes) and Google-hosted DM Sans / Fraunces fonts. Navigation is a `Header` inside `InvestmentsPage` with dead `#` links; there is no router. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- shadcn/ui on Tailwind v4 as the way UI is built from now on.
- Sidebar navigation replacing the top header, with unchanged page behavior and colors.
- Remove hand-written component CSS once components are migrated.

**Non-Goals:**
- Routing, real Dashboard/Transactions pages, dark mode.
- Changing `lib/positions.ts`, `lib/format.ts` or any API call.
- Adopting shadcn's `chart` wrapper around Recharts.

## Decisions

- **Tailwind v4 via `@tailwindcss/vite`, shadcn initialised with CSS variables.** This is what the shadcn CLI targets; `@/*` alias maps to `src/*` in `vite.config.ts` and the tsconfigs (TypeScript 7 no longer supports `baseUrl`, so only `paths` is set). The CLI's current default style (`base-nova`) is built on Base UI primitives rather than Radix; we accept that default. `cn` is the standard `clsx` + `tailwind-merge` helper in `src/lib/utils.ts`. Alternative (copying components by hand) rejected: loses CLI updates.
- **Theme by variable mapping, single light theme.** Existing tokens are assigned to shadcn semantic variables in `:root`: `--background` #fffbf0, `--card` #fff, `--border` #f0e6cc, `--foreground` #2b2113, `--muted-foreground` #6f624a, `--primary` #f4b400 (foreground #2b2113), `--accent` #fff0c2, `--secondary`/`--muted` #fff9e6, `--ring` #2b2113, `--destructive` #9a2a1a, sidebar variables to match (white sidebar, accent #fff0c2, primary #f4b400). Domain colors `--gain`, `--cheddar-deep`, `--cheddar-line` are kept and exposed through `@theme inline` (`text-gain`, `text-loss`, `bg-cheddar-deep`). `--radius` is set so cards keep ~20px corners. Dark-mode variables are omitted.
- **Fonts: `@fontsource-variable/geist` and `geist-mono`**, imported in `main.tsx`, mapped to `--font-sans` / `--font-mono`; Google Fonts tags removed from `index.html`. Self-hosting avoids a third-party request. Tabular numerals stay enabled globally. Alternative: keep DM Sans/Fraunces — rejected by user.
- **Sidebar:** shadcn `Sidebar` with `collapsible="icon"`. `SidebarProvider` and `SidebarInset` live in `App.tsx`; a new `AppSidebar` component holds the logo + wordmark (existing `Logo`) and three `SidebarMenuButton`s (lucide icons) with `href="#"`; Investments gets `isActive` and `aria-current="page"`. A `SidebarTrigger` sits in a slim top bar inside the inset so both desktop collapse and the mobile sheet have a control. Nav targets remain placeholders because no router exists.
- **Component mapping:** `.card` → `Card`; buttons → `Button` (ghost/icon variants, 44px minimum touch targets preserved with size classes); rename input → `Input`; `RangeSelector` → `ToggleGroup` (single; Base UI passes an array value and still sets `aria-pressed`) with a guard that ignores the empty value emitted on re-click so exactly one range is always selected; account expand/collapse → `Collapsible` whose trigger keeps `aria-expanded` and the existing accessible name; loading state → `Skeleton`; allocation bars → `Progress`; rename confirmation → Sonner `toast`, with the `Toaster` in `App.tsx` (its live region replaces the hand-made `role="status"` div).
- **Table markup (resolved):** one `Table` with a `TableBody` per account; expand/collapse is a controlled `open` state that conditionally renders holding rows, with the same `aria-expanded` button. `SidebarInset` renders the page's `<main>`, so the content wrapper is a `div`.
- **Positions table:** use shadcn `Table` primitives with one `TableBody` per account so groups remain real table sections; the Collapsible wraps rows via `asChild`. If Radix `Collapsible` cannot be applied to `<tbody>` cleanly, fall back to a controlled `open` state that conditionally renders holding rows, keeping the same `aria-expanded` button. Visible behavior must match the existing specs either way.
- **Recharts untouched** apart from replacing hex literals/tooltip classes with theme variables/Tailwind classes where trivial.
- **Lint:** `react/only-export-components` is turned off for `src/components/ui/**` (and `set-state-in-effect` for generated `src/hooks/**`) since shadcn files export variant helpers alongside components.

## Risks / Trade-offs

- [Tailwind preflight changes defaults (heading sizes, button cursor, borders)] → Visual check at three widths; set explicit classes during migration.
- [Collapsible/table markup mismatch] → Fallback described above.
- [ToggleGroup exposes radio/pressed semantics instead of `aria-pressed` buttons] → Accept; still keyboard-operable and exposes selected state, as the spec requires.
- [Large dependency/CSS churn in one change] → Migrate in task order with lint/test/build after each group.
- [Docker/CI `npm ci` and build] → Lockfile committed; verify `npm run build` and, if available, the Docker build.

## Migration Plan

Single deploy of the static bundle; no data or API migration. Rollback is reverting the change.
