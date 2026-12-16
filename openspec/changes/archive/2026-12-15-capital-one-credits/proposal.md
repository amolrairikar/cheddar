## Why

Capital One sends a "credit posted" alert when a return or refund lands on a card (e.g. subject "You have a credit from AMAZON MKTPLACE PMTS"). The Capital One parser only understands purchase alerts, so these emails are rejected and returns never reach the transaction list, leaving balances overstated.

## What Changes

- Parse Capital One credit-posted alerts from the plain-text body as **positive** transactions: merchant from the "<merchant> recently credited your account for $X" sentence, amount from the same sentence, account from the "<card> Card...NNNN" line.
- Purchase and pending-authorization alerts are unchanged.
- Add a redacted test case derived from a real credit email.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `institution-parsers`: the "Capital One emails" requirement also covers credit-posted alerts as positive transactions.

## Impact

- `api/email_parser/parsing/parsers/capital_one.py`: new credit shape.
- `tests/parsing/cases/capital_one/credit_posted.toml`: new redacted case.
- `openspec/specs/institution-parsers/spec.md`: updated on sync.
- No API, schema or dependency changes.
