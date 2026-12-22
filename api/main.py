"""FastAPI app exposing the email load/parse pipeline."""

from __future__ import annotations

import sqlite3
import threading
from contextlib import closing

import db
from email_parser.loading import (
    ImapConfig,
    ImapLoader,
    LoaderConfigError,
    LoaderError,
    LoadResult,
    load_and_parse,
)
from email_parser.parsing import PositionSummary
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from logging_config import configure_logging, get_logger
from routers import categories, positions, recurring, rules, transactions
from schemas import HealthResponse, RefreshResponse

configure_logging()
logger = get_logger("main")

app = FastAPI(title="cheddar")
# The UI runs on its own loopback port, so the browser needs CORS to read the API.
# Reads and the methods that change data (PUT, PATCH, POST, DELETE), but only from loopback
# origins: the API has no authentication.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"],
)
app.include_router(transactions.router)
app.include_router(recurring.router)
app.include_router(categories.router)
app.include_router(rules.router)
app.include_router(positions.router)

_refresh_lock = threading.Lock()


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> Response:
    """FastAPI's usual 422, except when the rejected input cannot be sent back.

    JSON can carry an unpaired surrogate such as "\\ud800", and echoing it would
    fail with a 500.
    """
    try:
        return await request_validation_exception_handler(request, exc)
    except UnicodeEncodeError:
        return JSONResponse({"detail": "text must be valid Unicode"}, status_code=422)


def _persist(loaded: LoadResult) -> None:
    """Save every parsed result in one database transaction (all or nothing)."""
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            for entry in loaded.parsed:
                if isinstance(entry.result, PositionSummary):
                    db.save_position_summary(conn, entry.result)
                else:
                    db.save_transaction(conn, entry.result, entry.message_id)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not save results to the database")
        raise HTTPException(
            status_code=500, detail="could not save results to the database") from exc


@app.get("/health")
def health() -> HealthResponse:
    return HealthResponse()


@app.post("/refresh")
def refresh() -> RefreshResponse:
    if not _refresh_lock.acquire(blocking=False):
        logger.warning("refresh rejected: another refresh is in progress")
        raise HTTPException(status_code=409, detail="a refresh is already in progress")
    try:
        logger.info("refresh started")
        with ImapLoader(ImapConfig.from_env()) as loader:
            loaded = load_and_parse(loader)
            logger.info(
                "emails loaded: %d parsed, %d failed", len(loaded.parsed), len(loaded.failed))
            _persist(loaded)
            logger.info("persisted %d parsed results", len(loaded.parsed))
            cfg = loader.config
            processed = [e.uid for e in loaded.parsed]
            failed = [e.uid for e in loaded.failed if e.downloaded]
            loader.move(processed, cfg.processed_folder)
            # Emails that were not downloaded stay pending for the next refresh.
            loader.move(failed, cfg.failed_folder)
            logger.info(
                "moved %d emails to %s and %d to %s",
                len(processed), cfg.processed_folder, len(failed), cfg.failed_folder)
    except LoaderConfigError as exc:
        logger.exception("refresh failed: mail loader is misconfigured")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except LoaderError as exc:
        logger.exception("refresh failed: mail loader error")
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        _refresh_lock.release()
    logger.info("refresh finished")
    return RefreshResponse.from_load_result(loaded)

