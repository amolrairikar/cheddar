"""FastAPI app exposing the email load/parse pipeline."""

from __future__ import annotations

import sqlite3
import threading
from contextlib import closing

import crypto
import db
import mail
from email_parser.loading import (
    ImapConfig,
    ImapLoader,
    LoaderError,
    LoadResult,
    load_and_parse,
)
from email_parser.parsing import PositionSummary
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from logging_config import configure_logging, get_logger
from routers import categories, positions, recurring, rules, transactions, users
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
app.include_router(users.router)

_refresh_lock = threading.Lock()


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> Response:
    """FastAPI's usual 422, except when the rejected input cannot be sent back.

    JSON can carry an unpaired surrogate such as "\\ud800", and echoing it would
    fail with a 500.

    Errors on the user endpoints never repeat the input, which can hold the password.
    """
    try:
        if request.url.path.rstrip("/") == "/user":
            errors = [{key: error[key] for key in ("type", "loc", "msg")} for error in exc.errors()]
            return JSONResponse({"detail": jsonable_encoder(errors)}, status_code=422)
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


def _mail_config() -> ImapConfig:
    """The user's mail settings; 409 until there is a user."""
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            user = db.get_user(conn)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not read the user from the database")
        raise HTTPException(
            status_code=500, detail="could not read the user from the database") from exc
    if user is None:
        logger.warning("refresh rejected: onboarding is not complete")
        raise HTTPException(status_code=409, detail="complete onboarding before refreshing")
    return mail.config_for(user, crypto.decrypt(user.imap_password))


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
        with ImapLoader(_mail_config()) as loader:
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
    except crypto.SecretKeyError as exc:
        logger.exception("refresh failed: the saved password cannot be read")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except LoaderError as exc:
        logger.exception("refresh failed: mail loader error")
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        _refresh_lock.release()
    logger.info("refresh finished")
    return RefreshResponse.from_load_result(loaded)

