## Context

`CapitalOneParser` (`api/email_parser/parsing/parsers/capital_one.py`) matches two regexes on the plain text and returns `None` otherwise, which the registry reports as a parse error. Credit emails use a different layout: the card appears as `Venture X Card...4950` (no "About your … ending in"), and the amount sits in a "recently credited your account for $X" sentence. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Recognize credit-posted alerts and emit positive transactions in the same account-label format as purchases.

**Non-Goals:**
- Other Capital One alert types (payments, statements, declines).
- Using the transaction date in the body; the email date remains the timestamp, as for purchases.

## Decisions

- **Extend the existing parser, try purchase first, then credit.** Both shapes are distinct enough that order does not matter; this keeps one parser per institution as the registry expects. Alternative: a second parser class for the same sender — rejected, the registry dispatches by institution.
- **Anchor the card regex per line** (`^<card> Card...NNNN$`, multiline) so it cannot swallow preceding lines such as the "[Venture X]" markers. Alternative: lazy match over the whole text — rejected, risks a wrong card name.
- **Merchant/amount from the "recently credited your account for" sentence**, whitespace-normalized to tolerate wrapping, reusing `AMOUNT`, `parse_amount`, `nonzero`, `normalize_ws` from `_common.py`.
- **Test fixture is redacted** (fake address, card digits, amount, merchant; links replaced with REDACTED) while keeping wording and layout; expected values are written from the email text, not parser output.

## Risks / Trade-offs

- [Capital One changes credit wording] → the email is rejected with a parse error rather than mis-parsed; add a new case.
- [Credits that are not returns (e.g. statement credits) share this wording] → treated as positive transactions, which is correct for balance purposes.
