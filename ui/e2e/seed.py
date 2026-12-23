"""Seed a throwaway Cheddar database for the Playwright UI tests.

Usage: python seed.py <db-path> [--extra N] [--no-positions] [--no-transactions] [--recurring]

The file is deleted first, so every run starts from the same data. Dates are relative to
ANCHOR (the day the tests pin the browser clock to), so the default "last 30 days" range
is Nov 20 - Dec 19, 2026.

The default dataset has exactly IN_RANGE active transactions inside that range (3 pages of
15), 3 more outside it, and 1 soft-deleted one that must never be shown. ``--extra N`` adds
N more in-range transactions, for tests that need many pages.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "api"))

import db
from email_parser.parsing.models import InvestmentPosition, PositionSummary

ANCHOR = date(2026, 12, 19)
IN_RANGE = 41

SAPPHIRE = "Chase Sapphire ****1234"
CAPONE = "Capital One ****9876"
CHECKING = "Chase Checking ****5555"

# (days before ANCHOR, merchant, amount, type, account, category, tags, notes, reviewed)
NAMED = [
    (0, "Whole Foods", "-54.20", "Expense", SAPPHIRE, "Groceries", [], None, False),
    (0, "Uber", "-18.23", "Expense", SAPPHIRE, "Transport", ["work"], None, False),
    (0, "Paycheck", "2500.00", "Income", CHECKING, "Paycheck", [], None, True),
    (1, "UBER * EATS PENDING", "-32.10", "Expense", SAPPHIRE, "Dining", [], None, False),
    (1, "Olive Garden", "-88.00", "Expense", CAPONE, "Dining", [], "Birthday dinner", True),
    (2, "Party City", "-23.50", "Expense", CAPONE, "Shopping", ["birthday"], None, False),
    (2, "Amazon Refund", "-18.23", "Income", SAPPHIRE, "Shopping", [], None, True),
    (3, "Lyft", "-14.75", "Expense", SAPPHIRE, "Transport", ["work"], None, True),
    (3, "Mystery Charge", "-7.77", "Expense", CAPONE, None, [], None, False),
    (4, "Delta Airlines", "-412.00", "Expense", SAPPHIRE, "Travel", ["trip", "work", "flights"],
     "Conference trip", False),
    (5, "Chipotle", "-11.45", "Expense", CAPONE, "Dining", [], None, True),
    (6, "Cash Deposit", "60.00", "Income", CHECKING, None, [], None, False),
    (29, "Edge Start Cafe", "-5.00", "Expense", CAPONE, "Dining", [], None, True),  # Nov 20
]
# Outside the default range, still active.
OUTSIDE = [
    (30, "Before Range Store", "-9.99", "Expense", CAPONE, "Shopping", [], None, True),  # Nov 19
    (60, "Old Gym Membership", "-40.00", "Expense", CAPONE, "Health & Wellness", [], None, True),
    (200, "Old Rent", "-1500.00", "Expense", CHECKING, "Mortgage/Rent", [], None, True),
]
FILLER_CATEGORIES = ["Groceries", "Dining", "Transport", "Shopping", "Utilities",
                     "Entertainment", "Health & Wellness", None]


def add(conn, row, extra_tags=()):
    days, merchant, amount, kind, account, category, tags, notes, reviewed = row
    day = (ANCHOR - timedelta(days=days)).isoformat()
    item = db.create_transaction(
        conn, merchant=merchant, amount=amount, transaction_type=kind,
        transaction_date=day, account=account, category=category,
        tags=[*tags, *extra_tags], notes=notes)
    if reviewed:
        db.update_transaction(conn, item["id"], {"reviewed": True})
    return item


def seed_transactions(conn, extra: int) -> None:
    for row in NAMED:
        item = add(conn, row)
        if row[1] == "UBER * EATS PENDING":
            db.update_transaction(conn, item["id"], {"merchant": "Uber Eats"})
        if row[1] == "Mystery Charge":
            # No transaction type: the sign of the amount decides the direction.
            db.update_transaction(conn, item["id"], {"transaction_type": None})
    for row in OUTSIDE:
        add(conn, row)
    for i in range(IN_RANGE - len(NAMED) + extra):
        row = (
            7 + i % 22, f"Store {i + 1:02d}", f"-{10 + i}.{i % 100:02d}", "Expense",
            CAPONE if i % 2 else SAPPHIRE, FILLER_CATEGORIES[i % len(FILLER_CATEGORIES)],
            [], None, i % 3 == 0)
        add(conn, row)
    doomed = add(conn, (3, "Deleted Store", "-1.00", "Expense", CAPONE, None, [], None, False))
    db.soft_delete_transactions(conn, [doomed["id"]])
    # Rows from the email parser always have a source email; only hand-added ones do not.
    conn.execute("UPDATE transactions SET source_email_id = 'seed-' || id")
    conn.execute(
        "UPDATE transactions SET friendly_account_name = 'Sapphire'"
        " WHERE original_account_name = ?", (SAPPHIRE,))


def seed_recurring(conn) -> None:
    """Netflix history with no rule yet, plus three recurring transactions (today is Dec 19).

    Rent (1st, paid on time), Allstate Auto (15th, nothing paid in December: late) and
    Payroll (every 2 weeks, income; the next one is still to come).
    """
    def rule(frequency, **over):
        base = {"frequency": frequency, "interval_every": None, "interval_unit": None,
                "nth": None, "weekday": None, "end_type": "never", "end_date": None,
                "end_count": None, "amount": None}
        return {**base, **over}

    def make(merchant, amount, kind, day, category=None):
        return db.create_transaction(
            conn, merchant=merchant, amount=amount, transaction_type=kind,
            transaction_date=day, account=CHECKING, category=category, tags=[], notes=None)

    for day in ("2026-09-14", "2026-10-14", "2026-11-14", "2026-12-14"):
        make("Netflix", "-15.49", "Expense", day, "Entertainment")
    for day in ("2026-10-01", "2026-11-01"):
        make("Rent", "-1850.00", "Expense", day, "Mortgage/Rent")
    db.set_recurrence(conn, make("Rent", "-1850.00", "Expense", "2026-12-01", "Mortgage/Rent")["id"],
                      rule("monthly"))
    db.set_recurrence(conn, make("Allstate Auto", "-412.00", "Expense", "2026-11-15")["id"],
                      rule("monthly"))
    for day in ("2026-11-27", "2026-12-11"):
        make("Payroll", "3200.00", "Income", day, "Paycheck")
    db.set_recurrence(conn, make("Payroll", "3200.00", "Income", "2026-11-13", "Paycheck")["id"],
                      rule("biweekly"))


def seed_positions(conn) -> None:
    accounts = {
        "Fidelity Brokerage 1111": ("Brokerage", [("VTI", "10", "250.00"), ("AAPL", "5", "190.00")]),
        "Fidelity Roth IRA 2222": ("Roth IRA", [("VXUS", "20", "60.00"), ("BND", "15", "72.00")]),
    }
    # Weekly snapshots for 80 weeks, with prices drifting up so ranges differ.
    for week in range(80):
        day = date(2026, 12, 18) - timedelta(weeks=week)
        factor = Decimal(1) - Decimal(week) * Decimal("0.004")
        for account, (_, holdings) in accounts.items():
            positions = []
            for ticker, qty, price in holdings:
                p = (Decimal(price) * factor).quantize(Decimal("0.01"))
                positions.append(InvestmentPosition(
                    ticker, Decimal(qty), p, p * Decimal(qty), account, "Brokerage",
                    f"{day.isoformat()}T21:00:00+00:00"))
            db.save_position_summary(conn, PositionSummary(
                account, f"{day.isoformat()}T21:00:00+00:00",
                sum((p.value for p in positions), Decimal(0)), tuple(positions)))
    # Only the Roth IRA has a friendly name; the brokerage shows its raw account name.
    db.set_account_friendly_name(conn, "Fidelity Roth IRA 2222", "Roth IRA")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("path")
    parser.add_argument("--extra", type=int, default=0)
    parser.add_argument("--no-positions", action="store_true")
    parser.add_argument("--no-transactions", action="store_true")
    parser.add_argument("--recurring", action="store_true")
    args = parser.parse_args()
    path = Path(args.path)
    for suffix in ("", "-wal", "-shm", "-journal"):
        Path(f"{path}{suffix}").unlink(missing_ok=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    from contextlib import closing
    with closing(db.connect(str(path))) as conn, conn:
        # Without a user the UI shows onboarding. No test signs in to mail with this one.
        db.create_user(conn, {
            "first_name": "Alex", "imap_user": "alex@example.com", "imap_password": "unused",
            "pending_folder": "transactions-pending",
            "processed_folder": "transactions-processed",
            "failed_folder": "transactions-failed"})
        if not args.no_transactions:
            seed_transactions(conn, args.extra)
        if args.recurring:
            seed_recurring(conn)
        if not args.no_positions:
            seed_positions(conn)


if __name__ == "__main__":
    main()
