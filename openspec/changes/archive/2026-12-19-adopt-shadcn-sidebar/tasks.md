## 1. Tooling setup

- [x] 1.1 Install Tailwind v4 and `@tailwindcss/vite`, add the plugin and the `@/*` alias to `vite.config.ts`, `tsconfig.json` and `tsconfig.app.json`; verify `npm run build` succeeds
- [x] 1.2 Run `shadcn init` (Vite, CSS variables) to create `components.json` and `src/lib/utils.ts`; verify the files exist and the build still passes
- [x] 1.3 Turn off `react/only-export-components` for `src/components/ui/**` in `.oxlintrc.json`; verify `npm run lint` is clean

## 2. Theme and fonts

- [x] 2.1 Map the cheddar tokens to shadcn semantic and sidebar variables (plus `--gain`/`--loss`/cheddar colors via `@theme inline`) in `src/index.css`; verify values against the design doc
- [x] 2.2 Install `@fontsource-variable/geist` and `geist-mono`, import them in `main.tsx`, set `--font-sans`/`--font-mono`, and remove the Google Fonts tags from `index.html`; verify in the browser that text renders in Geist with no request to fonts.googleapis.com

## 3. Components

- [x] 3.1 Add shadcn `sidebar`, `button`, `card`, `input`, `collapsible`, `table`, `toggle-group`, `skeleton`, `sonner`, `progress`; verify they are under `src/components/ui/` and the build passes

## 4. Sidebar layout

- [x] 4.1 Create `AppSidebar` (logo + wordmark, Dashboard/Transactions/Investments with icons, Investments `isActive` and `aria-current="page"`, `collapsible="icon"`) and wrap the app in `SidebarProvider`/`SidebarInset` with a `SidebarTrigger` top bar in `App.tsx`; verify the page shows the sidebar on desktop, collapses to icons, and opens as an overlay at mobile width
- [x] 4.2 Remove `Header` from `InvestmentsPage` and the `.site-header`/`.nav`/`.brand` CSS; verify no references remain (`grep`) and lint passes

## 5. Migrate Investments UI

- [x] 5.1 Migrate `InvestmentsPage` growth card, loading skeleton, empty and error states to `Card`/`Skeleton`/`Button`; verify each state in the browser (stop the API for the error state and retry)
- [x] 5.2 Replace `RangeSelector` with `ToggleGroup`, ignoring deselect so one range is always selected; verify keyboard operation and that the chart and change figure update
- [x] 5.3 Migrate `PositionsTable` and `NameEditor` to `Table`, `Collapsible`, `Button`, `Input`, `Progress`; verify expand/collapse, editing without collapsing, Enter/Escape, 50-character limit, save failure and ordering
- [x] 5.4 Replace the hand-made toast with Sonner (`Toaster` in `App.tsx`); verify a rename and a cleared name each show a confirmation
- [x] 5.5 Point `GrowthChart` colors and tooltip styling at theme variables/Tailwind classes; verify hover tooltip, marker and right-edge behavior are unchanged
- [x] 5.6 Delete obsolete rules from `src/index.css`; verify only theme variables and base styles remain

## 6. Verification and docs

- [x] 6.1 Run `npm run lint`, `npm test` and `npm run build` in `ui/`; verify all pass
- [x] 6.2 Visually check at ~1280px, ~768px and ~375px against the cheddar theme, and check contrast of text is at least 4.5:1; verify sidebar collapsed/expanded and mobile overlay
- [x] 6.3 Update `ui/README.md` for the new stack and how to add shadcn components; verify the README describes Tailwind, shadcn and Geist
