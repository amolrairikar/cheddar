## Context

The Categories page (`CategoriesPage.tsx` with `CategoryEditor.tsx`) is the pattern: a list card on the left, a side panel that appears on selection, hash routing in `lib/route.ts`, requests through `request()` in `lib/transactions.ts`, sonner toasts for confirmations. The rules API (`rules-engine-api`) returns rules with their conditions and actions as JSON and takes the same shape back. `create-rule-from-edit` needs the same rule form inside a dialog, prefilled from a transaction.

## Goals / Non-Goals

**Goals:**
- A page that follows the Categories page's look and behavior.
- One rule form used by the page now and by the "Create rule" dialog later.
- Everything keyboard-operable, including reordering.

**Non-Goals:**
- Drag and drop reordering (needs a new dependency; the buttons cover the need).
- The "Create rule" card (next change).

## Decisions

**Pure helpers in `lib/rules.ts`.** Types for the API shapes; a *draft* type where every input is text or a flag (what a form edits); `toPayload(draft)` returning the API's conditions and actions or null; `problemOf(draft)` returning the first reason the draft is not valid; `draftOf(rule)` for editing; `summary(rule)` for the list. Validation mirrors the API's rules so the save button is right before any request, and the API stays the authority (a 422 is still shown). This keeps components thin and makes the logic unit-testable like `lib/categories.ts`.

**`RuleForm` owns the form, `RuleEditor` owns the panel.** `RuleForm` takes an initial draft, the categories, suggestions for accounts and tags, an optional `ruleId` for the preview, and reports the draft up. It renders name, conditions, actions and the preview, so the dialog in the next change is `RuleForm` plus its own buttons. `RuleEditor` adds the panel chrome, save, cancel and delete.

**Fields switched on, not present.** In "Set fields" every action row is always shown with a checkbox; unchecked rows are left out of the payload. This lets the dialog open with all edited fields pre-checked and lets a user see what a rule could also do.

**Refetch after a change.** After create, patch, delete, reorder and switch the page reloads `GET /rules` quietly instead of merging responses: positions and match counts of other rules can change, and the list is small. Reorder and switch update the list optimistically only through the response, never before it (a failure leaves the list as it was).

**Live preview is debounced and abortable.** The form requests `POST /rules/preview` 400 ms after the last change while the draft is valid, aborts a request that is overtaken, and ignores late answers. A failed preview does not block saving.

**Categories as a native select, accounts as a text field with suggestions.** A rule names a category by name and the API checks it; a select of the loaded categories (the page already fetches them) is the simplest accessible control. Accounts come from the transactions' original account names via a datalist, with free text allowed because the API only compares text.

**Patching only what changed.** The editor compares the payload to the stored rule field by field (JSON equality) and sends `PATCH` with the differing keys, matching how the Categories editor works.

## Risks / Trade-offs

- [Validation is duplicated between the form and the API] → the form's checks are the same simple rules; the API's 422 is still surfaced if they ever drift.
- [Preview on a big database does a full apply on the server] → debounced and aborted; fine at this scale.
- [Without drag and drop, moving a rule far takes several clicks] → accepted for v1; reorder can add dragging later without an API change.

## Preview content

`PreviewBox` shows one summary sentence that accounts for every match (changes, already have these values, skipped), then sample rows: date, merchant, signed amount (using the existing money formatting that tells inflow from outflow, replacing `magnitude`) and, under it, each change as before → after, or "No change" / the skip reason. "and N more" follows when `matched` exceeds the sample. Field labels and change formatting live in `lib/rules.ts`.
