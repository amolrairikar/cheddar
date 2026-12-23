"""Endpoints for the person using the app: onboarding and account settings.

No response or log record here holds the password.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Generator, Mapping
from contextlib import closing, contextmanager
from dataclasses import replace

import crypto
import db
import mail
from email_parser.loading import (
    ImapLoader,
    LoaderError,
    LoginRejectedError,
    MissingFoldersError,
)
from fastapi import APIRouter, HTTPException
from logging_config import get_logger
from schemas import UserCreate, UserOut, UserResponse, UserUpdate

router = APIRouter()
logger = get_logger("users")

_FOLDERS = ("pending_folder", "processed_folder", "failed_folder")


def _error(status: int, field: str | None, message: str) -> HTTPException:
    """``field`` tells the UI which input the message is about."""
    return HTTPException(status_code=status, detail={"field": field, "message": message})


@contextmanager
def _database() -> Generator[sqlite3.Connection]:
    """A connection in one transaction, with database failures turned into a 500."""
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            yield conn
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not use the user database")
        raise _error(500, None, "could not use the database") from exc


def _current() -> db.User | None:
    with _database() as conn:
        return db.get_user(conn)


def _out(user: db.User) -> UserOut:
    return UserOut(
        user_id=user.user_id, first_name=user.first_name, email=user.imap_user,
        pending_folder=user.pending_folder, processed_folder=user.processed_folder,
        failed_folder=user.failed_folder)


def _require_distinct(folders: Mapping[str, str]) -> None:
    seen: set[str] = set()
    for field in _FOLDERS:
        name = folders[field].casefold()
        if name in seen:
            raise _error(422, field, "each folder needs a different name")
        seen.add(name)


def _verify(user: db.User, password: str) -> None:
    """Sign in and check the folders, so nothing unusable is saved."""
    try:
        with ImapLoader(mail.config_for(user, password)) as loader:
            loader.verify_folders()
    except LoginRejectedError as exc:
        logger.warning("mail check failed: sign-in was rejected")
        raise _error(
            422, "password",
            "The mail server rejected the sign-in. Check the email and password.") from exc
    except MissingFoldersError as exc:
        logger.warning("mail check failed: %d folder(s) not found", len(exc.folders))
        raise _error(
            422, "folders",
            "These folders were not found in your mailbox: " + ", ".join(exc.folders)) from exc
    except LoaderError as exc:
        logger.warning("mail check failed: the server could not be reached", exc_info=True)
        raise _error(502, None, "The mail server could not be reached. Try again.") from exc


@router.get("/user")
def read_user() -> UserResponse:
    user = _current()
    return UserResponse(
        user=None if user is None else _out(user),
        secret_key_configured=crypto.key_configured())


@router.post("/user", status_code=201)
def create_user(new: UserCreate) -> UserOut:
    exists = _error(409, None, "a user already exists")
    if _current() is not None:
        raise exists
    _require_distinct(new.model_dump())
    try:
        token = crypto.encrypt(new.password)
    except crypto.SecretKeyError as exc:
        logger.warning("create user rejected: no usable encryption key")
        raise _error(500, None, str(exc)) from exc
    fields = {"first_name": new.first_name, "imap_user": new.email, "imap_password": token,
              **{name: getattr(new, name) for name in _FOLDERS}}
    _verify(db.User(user_id="", **fields), new.password)
    try:
        with _database() as conn:
            user = db.create_user(conn, fields)
    except db.UserExistsError as exc:
        raise exists from exc
    logger.info("created user")
    return _out(user)


@router.patch("/user")
def update_user(update: UserUpdate) -> UserOut:
    user = _current()
    if user is None:
        raise _error(404, None, "there is no user yet")
    given = update.model_dump(exclude_none=True)
    password = given.pop("password", "")
    if "email" in given:
        given["imap_user"] = given.pop("email")
    changes = {name: value for name, value in given.items() if value != getattr(user, name)}
    updated = replace(user, **changes)
    _require_distinct({name: getattr(updated, name) for name in _FOLDERS})
    if password or set(changes) - {"first_name"}:
        try:
            if password:
                changes["imap_password"] = crypto.encrypt(password)
            else:
                password = crypto.decrypt(user.imap_password)
        except crypto.SecretKeyError as exc:
            logger.warning("update user rejected: the encryption key cannot be used")
            raise _error(500, "password", str(exc)) from exc
        _verify(updated, password)
    with _database() as conn:
        db.update_user(conn, changes)
    logger.info("updated user")
    return _out(replace(user, **changes))
