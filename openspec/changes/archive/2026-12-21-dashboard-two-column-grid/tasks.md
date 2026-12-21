## 1. Dashboard grid

- [x] 1.1 In `ui/src/components/DashboardPage.tsx`, replace the `auto-fit` grid class on both the loaded grid and `Placeholders` with a shared `grid-cols-1 xl:grid-cols-2` constant; verify with a component test that both containers carry the two-column class and no `auto-fit` rule remains
- [x] 1.2 Run the UI unit tests and type check, and confirm they pass
- [x] 1.3 Check in the running app at a wide viewport (1440px+) that cards show two per row, and at a narrow viewport that they stack in one column
