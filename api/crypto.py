"""Encrypts the saved mail password with a key that is kept outside the database."""

from __future__ import annotations

import os

from cryptography.fernet import Fernet, InvalidToken

KEY_VARIABLE = "CHEDDAR_SECRET_KEY"


class SecretKeyError(Exception):
    """The encryption key is missing, unusable or not the one a secret was saved with."""


def _cipher() -> Fernet:
    key = os.environ.get(KEY_VARIABLE, "")
    try:
        return Fernet(key)
    except ValueError as exc:
        raise SecretKeyError(f"{KEY_VARIABLE} is not set to a valid key") from exc


def key_configured() -> bool:
    try:
        _cipher()
    except SecretKeyError:
        return False
    return True


def encrypt(text: str) -> str:
    return _cipher().encrypt(text.encode()).decode("ascii")


def decrypt(token: str) -> str:
    try:
        return _cipher().decrypt(token.encode("ascii")).decode()
    except InvalidToken as exc:
        raise SecretKeyError(
            f"the saved password cannot be read with this {KEY_VARIABLE};"
            " enter the password again") from exc
