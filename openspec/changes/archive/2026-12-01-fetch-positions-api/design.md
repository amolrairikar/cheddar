## Context

Positions are stored by `save_position_summary` in `investment_positions`, keyed by account, ticker and `snapshot_date`. `snapshot_date` is the email's `Date` header as UTC ISO 8601, so the first 10 characters are the UTC day and the strings sort chronologically. `GET /transactions` already has the date-filter and error conventions this endpoint follows. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- A read-only endpoint that reuses the transaction list's date validation and error style.

**Non-Goals:**
- Filters other than dates, pagination, balances (not stored) and any write operation.

## Decisions

- **Dates select history, no extra flag.** With no dates the endpoint returns current holdings; giving either date switches to a plain date-range filter over all snapshots. Alternative: an `all_snapshots` flag. Rejected because date parameters already express the audit use and match `GET /transactions`.
- **Latest snapshot per account, not per ticker.** The newest snapshot is the account's greatest `snapshot_date`, so a ticker that was sold (and so is missing from the newest email) isn't shown. Per-ticker latest would keep stale holdings. Implemented in SQL with a subquery on the account's `MAX(snapshot_date)`, using the string order of the stored timestamps.
- **Reuse existing pieces.** Reuse `PositionOut` for items, the strict `DateFilter` from `api/routers/transactions.py` (shared by import or moved to a common module) and the same read-error handling. The new router lives in `api/routers/positions.py`, included from `api/main.py`.
- **Ordering in SQL** by `account, snapshot_date, ticker` for stable output.

## Risks / Trade-offs

- [An account whose newest email lists no positions can't be recorded, because the parser rejects empty tables, so the last known holdings stay visible] → Accepted; the history parameters let a client see snapshot dates.
- [`snapshot_date` string comparison assumes all values share one UTC format] → The parser is the only writer and always stores UTC ISO 8601.
