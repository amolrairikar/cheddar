"""Revert every transaction in cheddar.db to what was parsed from its email.

    uv run python scripts/reset_transactions.py            # dry run: only reports
    uv run python scripts/reset_transactions.py --apply    # backs up the db, then resets

For transactions that came from an email, this clears every edit: merchant, amount,
date, category, type, notes, friendly account name, reviewed state, deleted state,
split group, pinned fields, tags, recurrence links and rule effects. Transactions with
no source email (created by hand, or the extra parts of a split) are deleted. Rules,
categories and recurring-transaction definitions on deleted rows are not otherwise touched.
Rules still exist and will re-apply the next time transactions are saved or edited.
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
import sys
from datetime import datetime
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--db", default="cheddar.db", type=Path)
    parser.add_argument("--apply", action="store_true", help="make the change (default: dry run)")
    args = parser.parse_args()

    if not args.db.exists():
        print(f"{args.db} not found", file=sys.stderr)
        return 1

    conn = sqlite3.connect(args.db)
    conn.execute("PRAGMA foreign_keys = ON")
    count = lambda sql: conn.execute(sql).fetchone()[0]
    print(f"transactions total:            {count('SELECT COUNT(*) FROM transactions')}")
    print(f"  to delete (no source email): {count('SELECT COUNT(*) FROM transactions WHERE source_email_id IS NULL')}")
    print(f"  to reset (from email):       {count('SELECT COUNT(*) FROM transactions WHERE source_email_id IS NOT NULL')}")

    if not args.apply:
        print("\nDry run. Re-run with --apply to make the change.")
        return 0

    backup = args.db.with_name(f"{args.db.name}.bak-{datetime.now():%Y%m%d-%H%M%S}")
    shutil.copy2(args.db, backup)
    print(f"\nBackup written to {backup}")

    with conn:
        # Children cascade: tags, recurrence, recurrence members, rule effects.
        conn.execute("DELETE FROM transactions WHERE source_email_id IS NULL")
        conn.execute("DELETE FROM transaction_tags")
        conn.execute("DELETE FROM transaction_recurrence_members")
        conn.execute("DELETE FROM transaction_recurrence")
        conn.execute("DELETE FROM transaction_rule_effects")
        conn.execute(
            "UPDATE transactions SET category = NULL, transaction_type = NULL, deleted_at = NULL,"
            " merchant = NULL, amount = NULL, friendly_account_name = NULL, reviewed_at = NULL,"
            " notes = NULL, transaction_date = NULL, split_group_id = NULL, pinned_fields = NULL")
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
