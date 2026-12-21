## Why

On large screens the Dashboard's card grid expands to three cards per row, because it packs as many 440px-wide columns as fit in the wide page container. The Dashboard is designed as two columns of cards, so the third column leaves cards cramped and the last row uneven.

## What Changes

- The Dashboard card grid (and its loading placeholders) shows at most two cards per row at every screen size, and one per row on narrow screens.
- No data, card, or routing changes.

## Capabilities

### New Capabilities

### Modified Capabilities
- `ui-dashboard`: the layout gains an explicit limit of two cards per row on wide screens. This capability is introduced by the unarchived `add-dashboard-page` change, so the delta is written as an ADDED requirement and that change must be archived (synced) first.

## Impact

- `ui/src/components/DashboardPage.tsx`: the grid class on the loaded grid and on the loading placeholders.
- UI component tests for the Dashboard layout, if any assert the grid class.
