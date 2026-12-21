## Context

`DashboardPage.tsx` sets the grid in two places (the loaded grid and the `Placeholders` component) to `repeat(auto-fit, minmax(min(440px,100%), 1fr))`. With the 1440px wide container (`App.tsx`), three columns of 440px fit on large screens. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Never more than two columns; one column when narrow.
- Placeholders and loaded grid share the same layout to avoid layout shift.

**Non-Goals:**
- Changing the container width, card sizes, or card order.

## Decisions

- **Explicit breakpoint columns instead of `auto-fit`:** use `grid-cols-1 xl:grid-cols-2`. The old rule produced two columns from about 904px of content width; at the `xl` (1280px) viewport the content area, after the sidebar and padding, is about 980px, so the switch from one to two columns happens at about the same place as today. Alternative: keep `auto-fit` and cap the container width at ~900px; rejected because it would also shrink the cards on large screens.
- **Single shared class:** hoist the grid class into one constant used by both the placeholders and the loaded grid so they cannot drift again.

## Risks / Trade-offs

- [Between 1024px and 1279px viewports the page may be one column where the old rule gave two on some widths] → The old rule already needed about 904px of content, which those widths rarely reach once the sidebar is open; accepted.
