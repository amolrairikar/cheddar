## 1. Parser

- [x] 1.1 Add credit-posted parsing to `CapitalOneParser` (positive amount, account "<card> <last4>") and verify the new case in 2.1 passes
- [x] 1.2 Confirm purchase alerts and the unrelated-email rejection still behave as before by running `uv run pytest tests/parsing`

## 2. Tests

- [x] 2.1 Generate a draft with `scripts/capture_email_case.py`, redact it, and save `tests/parsing/cases/capital_one/credit_posted.toml` with expected merchant, positive amount, and account; verify `test_case` picks it up and passes
- [x] 2.2 Add a test for a credit sentence wrapped across lines and verify it passes

## 3. Verification

- [x] 3.1 Run the original `.eml` through `message_to_email` and `parse_email` locally and confirm +33.14, "AMAZON MKTPLACE PMTS", "Venture X 4950", timestamp 2026-12-16T00:54:16+00:00
- [x] 3.2 Run `uv run pytest` and `openspec validate capital-one-credits` and verify both succeed
