"""Endpoint for the month's expected recurring transactions and whether each one arrived."""

from __future__ import annotations

import os
import sqlite3
from contextlib import closing
from datetime import UTC, date, datetime
from typing import Annotated

import db
import recurrence
from fastapi import APIRouter, HTTPException, Query
from logging_config import get_logger
from schemas import RecurringResponse

router = APIRouter()
logger = get_logger("recurring")

# Years 1900 to 2199 keep every date this endpoint works out inside Python's date range.
Month = Annotated[str, Query(pattern=r"^(19|20|21)\d{2}-(0[1-9]|1[0-2])$")]


def _today() -> date:
    """Today in UTC; CHEDDAR_TODAY (YYYY-MM-DD) pins it so end-to-end tests have fixed statuses."""
    pinned = os.environ.get("CHEDDAR_TODAY")
    return date.fromisoformat(pinned) if pinned else datetime.now(UTC).date()


@router.get("/recurring")
def list_recurring(month: Month) -> RecurringResponse:
    today = _today()
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            found = db.list_recurring(conn, date.fromisoformat(f"{month}-01"), today)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not read recurring transactions from the database")
        raise HTTPException(
            status_code=500, detail="could not read recurring transactions from the database"
        ) from exc
    logger.info("listed %d recurring occurrences for %s", len(found["occurrences"]), month)
    return RecurringResponse(
        month=month, today=today.isoformat(), grace_days=recurrence.GRACE_DAYS, **found)
