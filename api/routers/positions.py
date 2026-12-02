"""Read-only endpoint for listing stored investment positions."""

from __future__ import annotations

import sqlite3
from contextlib import closing

import db
from fastapi import APIRouter, HTTPException
from schemas import PositionListResponse

from routers.transactions import DateFilter

router = APIRouter()


@router.get("/positions")
def list_positions(
    start_date: DateFilter = None, end_date: DateFilter = None
) -> PositionListResponse:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="start_date must not be after end_date")
    try:
        with closing(db.connect(db.db_path())) as conn:
            items = db.list_positions(conn, start_date=start_date, end_date=end_date)
    except (sqlite3.Error, OSError) as exc:
        raise HTTPException(
            status_code=500, detail="could not read positions from the database") from exc
    return PositionListResponse(positions=items)
