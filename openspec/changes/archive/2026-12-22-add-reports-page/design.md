## Context

The UI already loads all transactions and categories client-side (Dashboard, Transactions), edits them through `useTransactionEditing` and `EditPanel`, and charts with Recharts 3.11. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:** build the agreed prototype from existing parts.

**Non-Goals:** new API endpoints; keeping the tab or period in the URL; drilldown from the Cash Flow charts.

## Decisions

- **Aggregate in the browser** in a pure `lib/reports.ts`, in integer cents, like `lib/dashboard.ts`. A server-side aggregate would add API surface for data the client already holds.
- **One component for Income and Spending**, parameterized by direction.
- **Recharts `Treemap`, `ComposedChart` and `Sankey`** rather than hand-drawn SVG. Treemap gets custom `content` for labels and focusable tiles; Sankey gets custom `node` and `link`, with `sort={false}` and `iterations={0}` to keep largest-first order. `ComposedChart` uses `stackOffset="sign"` so both bars share one slot around zero.
- **Label fit** is estimated from the tile's pixel size and the text length (no DOM text measurement), so it can be unit tested.
- **One `Sheet`** switches between the category view and `EditPanel`, avoiding stacked dialogs. The open transaction is held by id; a removal clears it.
- **Today is the browser's date**, as on the Transactions page, rather than an extra `GET /recurring` call.

## Risks / Trade-offs

- Small categories give tiny tiles that are hard to hit → tiles stay to scale by choice; the tooltip identifies them.
- Sankey labels may collide with many small categories → give the diagram a fixed tall height and node padding of at least a text line; check visually.
- The category colors are not all distinguishable → names appear in labels, tooltips and the tables.
