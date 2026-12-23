"""The user's saved mail settings in the form the loader takes."""

from __future__ import annotations

import db
from email_parser.loading import ImapConfig


def config_for(user: db.User, password: str) -> ImapConfig:
    """``password`` is the decrypted one."""
    return ImapConfig.for_mailbox(
        user.imap_user, password,
        user.pending_folder, user.processed_folder, user.failed_folder)
