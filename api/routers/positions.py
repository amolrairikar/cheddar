"""Endpoints for listing stored investment positions and naming their accounts."""

from __future__ import annotations

import sqlite3
from contextlib import closing

import db
from fastapi import APIRouter, HTTPException
from logging_config import get_logger
from schemas import (
    AccountNameResponse,
    AccountNameUpdate,
    PositionListItem,
    PositionListResponse,
)

from routers.transactions import DateFilter

router = APIRouter()
logger = get_logger("positions")


@router.get("/positions")
def list_positions(
    start_date: DateFilter = None, end_date: DateFilter = None
) -> PositionListResponse:
    if start_date and end_date and start_date > end_date:
        logger.warning("list positions rejected: start_date is after end_date")
        raise HTTPException(status_code=422, detail="start_date must not be after end_date")
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            items = db.list_positions(conn, start_date=start_date, end_date=end_date)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not read positions from the database")
        raise HTTPException(
            status_code=500, detail="could not read positions from the database") from exc
    logger.info("listed %d positions", len(items))
    return PositionListResponse(positions=[PositionListItem(**item) for item in items])


@router.put("/positions/accounts/{account}")
def set_account_friendly_name(account: str, update: AccountNameUpdate) -> AccountNameResponse:
    name = (update.friendly_name or "") or None
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            found = db.set_account_friendly_name(conn, account, name)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not save the account name to the database")
        raise HTTPException(
            status_code=500, detail="could not save the account name to the database") from exc
    if not found:
        logger.warning("account name rejected: account not found")
        raise HTTPException(status_code=404, detail="account not found")
    logger.info("%s the friendly name of an account", "set" if name else "cleared")
    return AccountNameResponse(account=account, friendly_name=name)
