"""Endpoints for listing, creating, editing, deleting and restoring stored transactions."""

from __future__ import annotations

import sqlite3
from contextlib import closing
from datetime import date
from typing import Annotated, Literal

import db
from fastapi import APIRouter, HTTPException, Path, Query
from logging_config import get_logger
from pydantic import BeforeValidator, StringConstraints
from schemas import (
    DeleteRequest,
    DeleteResponse,
    RestoreResponse,
    SplitRequest,
    SplitResponse,
    TransactionCreate,
    TransactionItem,
    TransactionListResponse,
    TransactionUpdate,
    require_date_format,
)

router = APIRouter()
logger = get_logger("transactions")


DateFilter = Annotated[date | None, BeforeValidator(require_date_format)]
TextFilter = Annotated[list[Annotated[str, StringConstraints(pattern=r"\S")]] | None, Query()]
TypeFilter = Annotated[list[Literal["Income", "Expense"]] | None, Query()]
# The upper bound is SQLite's largest integer; larger ones would overflow.
TransactionId = Annotated[int, Path(ge=1, le=2**63 - 1)]


@router.get("/transactions")
def list_transactions(
    deleted: bool = False,
    start_date: DateFilter = None,
    end_date: DateFilter = None,
    merchant: TextFilter = None,
    category: TextFilter = None,
    original_account_name: TextFilter = None,
    tag: TextFilter = None,
    transaction_type: TypeFilter = None,
) -> TransactionListResponse:
    if start_date and end_date and start_date > end_date:
        logger.warning("list transactions rejected: start_date is after end_date")
        raise HTTPException(status_code=422, detail="start_date must not be after end_date")
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            items = db.list_transactions(
                conn, deleted, start_date=start_date, end_date=end_date, merchants=merchant,
                categories=category, original_account_names=original_account_name, tags=tag,
                transaction_types=transaction_type)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not read transactions from the database")
        raise HTTPException(
            status_code=500, detail="could not read transactions from the database") from exc
    logger.info("listed %d transactions", len(items))
    return TransactionListResponse(transactions=items)


@router.post("/transactions", status_code=201)
def create_transaction(transaction: TransactionCreate) -> TransactionItem:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            item = db.create_transaction(conn, **transaction.values())  # ty: ignore[invalid-argument-type]
    except db.UnknownCategoryError as exc:
        logger.warning("create rejected: unknown category")
        raise HTTPException(status_code=422, detail="unknown category") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not create a transaction in the database")
        raise HTTPException(
            status_code=500, detail="could not create the transaction in the database") from exc
    logger.info("created transaction %d", item["id"])
    return TransactionItem(**item)


@router.patch("/transactions/{transaction_id}")
def update_transaction(
    transaction_id: TransactionId, update: TransactionUpdate
) -> TransactionItem:
    changes = update.changes()
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            item = db.update_transaction(conn, transaction_id, changes)
    except db.UnknownCategoryError as exc:
        logger.warning("update of transaction %d rejected: unknown category", transaction_id)
        raise HTTPException(status_code=422, detail="unknown category") from exc
    except db.RecurrenceUnlinkError as exc:
        logger.warning("unlink of transaction %d rejected: %s", transaction_id, exc)
        raise HTTPException(status_code=422, detail=f"cannot unlink: {exc}") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not update transaction %d in the database", transaction_id)
        raise HTTPException(
            status_code=500, detail="could not update the transaction in the database") from exc
    if item is None:
        logger.warning("update rejected: transaction %d not found", transaction_id)
        raise HTTPException(status_code=404, detail="transaction not found")
    logger.info("updated transaction %d (fields: %s)", transaction_id, ", ".join(changes))
    return TransactionItem(**item)


@router.post("/transactions/{transaction_id}/split")
def split_transaction(transaction_id: TransactionId, request: SplitRequest) -> SplitResponse:
    parts = [part.values() for part in request.parts]
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            items = db.split_transaction(conn, transaction_id, parts)
    except db.SplitAmountError as exc:
        logger.warning("split of transaction %d rejected: amounts do not add up", transaction_id)
        raise HTTPException(
            status_code=422, detail="the amounts must add up to the transaction's amount") from exc
    except db.UnknownCategoryError as exc:
        logger.warning("split of transaction %d rejected: unknown category", transaction_id)
        raise HTTPException(status_code=422, detail="unknown category") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not split transaction %d in the database", transaction_id)
        raise HTTPException(
            status_code=500, detail="could not split the transaction in the database") from exc
    if items is None:
        logger.warning("split rejected: transaction %d not found", transaction_id)
        raise HTTPException(status_code=404, detail="transaction not found")
    logger.info("split transaction %d into %d transactions", transaction_id, len(items))
    return SplitResponse(transactions=[TransactionItem(**item) for item in items])


@router.delete("/transactions")
def delete_transactions(request: DeleteRequest) -> DeleteResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            deleted = db.soft_delete_transactions(conn, request.ids)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not delete transactions from the database")
        raise HTTPException(
            status_code=500, detail="could not delete transactions from the database") from exc
    not_found = [i for i in dict.fromkeys(request.ids) if i not in deleted]
    logger.info("deleted %d transactions (%d not found)", len(deleted), len(not_found))
    return DeleteResponse(deleted=deleted, not_found=not_found)


@router.post("/transactions/restore")
def restore_transactions(request: DeleteRequest) -> RestoreResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            restored = db.restore_transactions(conn, request.ids)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not restore transactions in the database")
        raise HTTPException(
            status_code=500, detail="could not restore transactions in the database") from exc
    not_found = [i for i in dict.fromkeys(request.ids) if i not in restored]
    logger.info("restored %d transactions (%d not found)", len(restored), len(not_found))
    return RestoreResponse(restored=restored, not_found=not_found)
