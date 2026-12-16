## MODIFIED Requirements

### Requirement: Capital One emails
The system SHALL parse Capital One purchase and pending-authorization alerts from the plain-text body as negative transactions, taking the card name and last four digits from "About your <card> Card ending in NNNN" and the merchant and amount from the purchase sentence, tolerating line wrapping and thousands separators. The system SHALL also parse Capital One credit-posted alerts (returns and refunds) as positive transactions, taking the card name and last four digits from "<card> Card...NNNN" and the merchant and amount from the "<merchant> recently credited your account for $<amount>" sentence, with the account label formatted as "<card> <last four>" and the email date as timestamp.

#### Scenario: Wrapped purchase sentence
- **WHEN** the merchant name wraps across lines in a purchase of $1,200.50 on a Venture X card ending 4950
- **THEN** the result is -1200.50, merchant with whitespace normalized, account "Venture X 4950"

#### Scenario: Credit posted
- **WHEN** a Capital One body shows "Venture X Card...4950" and "AMAZON MKTPLACE PMTS recently credited your account for $33.14 on Dec. 14, 2026."
- **THEN** the result is +33.14, merchant "AMAZON MKTPLACE PMTS", account "Venture X 4950"

#### Scenario: Other Capital One email
- **WHEN** a Capital One email matches neither a purchase nor a credit shape
- **THEN** a parse error is raised
