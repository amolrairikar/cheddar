"""IMAP connection settings."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field

DEFAULT_HOST = "imap.gmail.com"
DEFAULT_PORT = 993
DEFAULT_FOLDER = "transactions-pending"
DEFAULT_PROCESSED_FOLDER = "transactions-processed"
DEFAULT_FAILED_FOLDER = "transactions-failed"


class LoaderError(Exception):
    """Fetching mail from the IMAP server failed."""


class LoginRejectedError(LoaderError):
    """The mail server refused the user name or password."""


class MissingFoldersError(LoaderError):
    """The mailbox lacks one or more of the configured folders."""

    def __init__(self, folders: list[str]) -> None:
        super().__init__("folders not found: " + ", ".join(folders))
        self.folders = folders


@dataclass(frozen=True)
class ImapConfig:
    user: str
    password: str = field(repr=False)
    host: str = DEFAULT_HOST
    port: int = DEFAULT_PORT
    folder: str = DEFAULT_FOLDER
    processed_folder: str = DEFAULT_PROCESSED_FOLDER
    failed_folder: str = DEFAULT_FAILED_FOLDER

    @classmethod
    def for_mailbox(
        cls, user: str, password: str, folder: str, processed_folder: str, failed_folder: str,
        env: Mapping[str, str] | None = None,
    ) -> ImapConfig:
        """Settings for one mailbox. Only the host is read from the environment."""
        env = os.environ if env is None else env
        return cls(
            user=user, password=password, host=env.get("CHEDDAR_IMAP_HOST") or DEFAULT_HOST,
            folder=folder, processed_folder=processed_folder, failed_folder=failed_folder)
