"""IMAP fetching, conversion to the parsing ``Email`` model, and moving handled mail.

Fetching never modifies the mailbox; moving messages is a separate, explicit step.
"""

from __future__ import annotations

import imaplib
import logging
from dataclasses import dataclass
from datetime import UTC
from email import message_from_bytes, policy
from email.message import EmailMessage
from email.utils import parsedate_to_datetime
from typing import Self, cast

from email_parser.parsing import Email

from .config import ImapConfig, LoaderError, LoginRejectedError, MissingFoldersError

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 30  # limit on each wait for the server, not on a whole load
MAX_CONSECUTIVE_BROKEN_FETCHES = 3


@dataclass(frozen=True)
class LoadedEmail:
    uid: str
    email: Email


def _body(msg: EmailMessage, kind: str) -> str:
    part = msg.get_body((kind,))
    if part is None:
        return ""
    try:
        return part.get_content()
    except (LookupError, ValueError):
        payload = cast("bytes", part.get_payload(decode=True) or b"")
        return payload.decode("utf-8", errors="replace")


def _utc_iso(value: str | None) -> str:
    if not value:
        raise ValueError("missing Date header")
    dt = parsedate_to_datetime(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).isoformat()


def message_to_email(msg: EmailMessage, uid: str) -> Email:
    """Convert a parsed message to ``Email``; ``uid`` is the Message-ID fallback."""
    return Email(
        message_id=str(msg["Message-ID"] or "").strip() or uid,
        sender=str(msg["From"] or ""),
        subject=str(msg["Subject"] or ""),
        date=_utc_iso(str(msg["Date"]) if msg["Date"] else None),
        plain=_body(msg, "plain"),
        html=_body(msg, "html"),
    )


class ImapLoader:
    """Context manager that fetches every message in the configured folder.

    Fetching is non-destructive: the folder is opened read-only and bodies are
    fetched with BODY.PEEK. Handled messages are relocated only by an explicit
    call to ``move``.
    """

    def __init__(self, config: ImapConfig) -> None:
        self.config = config
        self._conn: imaplib.IMAP4_SSL | None = None

    def __enter__(self) -> Self:
        self._connect()
        return self

    def _connect(self) -> imaplib.IMAP4_SSL:
        cfg = self.config
        log.info("connecting to %s:%s as %s", cfg.host, cfg.port, cfg.user)
        failure = f"could not log in to {cfg.host} as {cfg.user}"
        try:
            conn = imaplib.IMAP4_SSL(cfg.host, cfg.port, timeout=TIMEOUT_SECONDS)
            self._conn = conn
        except (imaplib.IMAP4.error, OSError) as exc:
            raise LoaderError(failure) from exc
        try:
            conn.login(cfg.user, cfg.password)
        except (imaplib.IMAP4.abort, OSError) as exc:  # abort subclasses error
            self._close()
            raise LoaderError(failure) from exc
        # ValueError: the name or password has characters IMAP login cannot send.
        except (imaplib.IMAP4.error, ValueError) as exc:
            self._close()
            raise LoginRejectedError(failure) from exc
        return conn

    def __exit__(self, *exc_info) -> None:
        self._close()

    def _close(self) -> None:
        conn, self._conn = self._conn, None
        if conn is None:
            return
        try:
            conn.logout()
        except (imaplib.IMAP4.error, OSError):
            pass

    def _discard(self) -> None:
        """Close a broken connection without sending anything more on it.

        A late reply may still be unread, and ``imaplib`` would hand its data to
        the next command, so the connection must never be reused.
        """
        conn, self._conn = self._conn, None
        assert conn is not None  # only called while connected
        try:
            conn.shutdown()
        except OSError:
            pass

    def _reconnect(self, uidvalidity: list) -> imaplib.IMAP4_SSL:
        """Open a new connection in which the UIDs found earlier are still valid."""
        log.info("reconnecting to %s", self.config.host)
        conn = self._connect()
        if self._select_pending(conn, readonly=True) != uidvalidity:
            raise LoaderError(
                f"message identifiers changed in folder {self.config.folder!r}")
        return conn

    def _select_pending(self, conn: imaplib.IMAP4_SSL, *, readonly: bool) -> list:
        """Select the pending folder and return its UIDVALIDITY response data."""
        folder = self.config.folder
        try:
            status, _ = conn.select(f'"{folder}"', readonly=readonly)
        except (imaplib.IMAP4.error, OSError) as exc:
            raise LoaderError(f"could not select folder {folder!r}") from exc
        if status != "OK":
            raise LoaderError(f"could not select folder {folder!r}")
        return conn.response("UIDVALIDITY")[1]

    def verify_folders(self) -> None:
        """Check that all three folders can be opened, without changing the mailbox."""
        if self._conn is None:
            raise LoaderError("loader is not connected; use it as a context manager")
        cfg = self.config
        missing = []
        for folder in (cfg.folder, cfg.processed_folder, cfg.failed_folder):
            try:
                status, _ = self._conn.select(f'"{folder}"', readonly=True)
            except (imaplib.IMAP4.abort, OSError) as exc:
                raise LoaderError(f"could not check folder {folder!r}") from exc
            except imaplib.IMAP4.error:
                status = "NO"
            if status != "OK":
                missing.append(folder)
        if missing:
            raise MissingFoldersError(missing)

    def move(self, uids: list[str], destination: str) -> None:
        """Move the given messages from the pending folder to ``destination``.

        Copies first and only flags the originals ``\\Deleted`` (then expunges)
        once the copy succeeded, so a missing destination loses nothing.
        """
        if self._conn is None:
            raise LoaderError("loader is not connected; use it as a context manager")
        if not uids:
            return
        conn = self._conn
        self._select_pending(conn, readonly=False)
        uid_set = ",".join(uids)
        try:
            status, _ = conn.uid("COPY", uid_set, f'"{destination}"')
            if status != "OK":
                raise LoaderError(f"could not copy messages to folder {destination!r}")
            status, _ = conn.uid("STORE", uid_set, "+FLAGS", r"(\Deleted)")
            if status != "OK":
                raise LoaderError(f"could not remove moved messages from {self.config.folder!r}")
            conn.expunge()
        except (imaplib.IMAP4.error, OSError) as exc:
            raise LoaderError(f"could not move messages to folder {destination!r}") from exc
        log.info("moved %d message(s) to %s", len(uids), destination)

    def fetch_emails(self) -> list[LoadedEmail]:
        """Fetch all messages; undecodable ones are skipped with a warning."""
        return [loaded for loaded, _, _ in self.fetch_raw() if loaded is not None]

    def fetch_raw(self) -> list[tuple[LoadedEmail | None, str, bool]]:
        """Fetch all messages as ``(loaded_or_None, uid, downloaded)`` tuples.

        ``None`` marks a message that could not be downloaded or converted, so
        callers can report it as a failure instead of losing it. ``downloaded``
        tells the two apart.

        A fetch that breaks the connection is followed by a reconnect. Raises
        ``LoaderError``, returning nothing, if that fails or if too many fetches
        in a row break the connection.
        """
        if self._conn is None:
            raise LoaderError("loader is not connected; use it as a context manager")
        conn, folder = self._conn, self.config.folder
        uidvalidity = self._select_pending(conn, readonly=True)
        try:
            status, data = conn.uid("SEARCH", None, "ALL")  # ty: ignore[invalid-argument-type]  # imaplib accepts a None charset
        except (imaplib.IMAP4.error, OSError) as exc:
            raise LoaderError(f"search failed in folder {folder!r}") from exc
        if status != "OK":
            raise LoaderError(f"search failed in folder {folder!r}")
        uids = data[0].decode().split() if data and data[0] else []
        log.info("found %d message(s) in %s", len(uids), folder)

        results: list[tuple[LoadedEmail | None, str, bool]] = []
        broken = 0  # consecutive fetches that broke the connection
        for uid in uids:
            try:
                status, parts = conn.uid("FETCH", uid, "(BODY.PEEK[])")
            except (imaplib.IMAP4.abort, OSError) as exc:  # abort subclasses error
                log.warning("connection broke fetching uid %s", uid, exc_info=True)
                results.append((None, uid, False))
                self._discard()
                broken += 1
                if broken >= MAX_CONSECUTIVE_BROKEN_FETCHES:
                    raise LoaderError(
                        f"connection broke on {broken} messages in a row"
                        f" in folder {folder!r}") from exc
                conn = self._reconnect(uidvalidity)
                continue
            except imaplib.IMAP4.error:  # a complete reply; the connection is usable
                log.warning("could not fetch uid %s", uid, exc_info=True)
                results.append((None, uid, False))
                broken = 0
                continue
            broken = 0
            raw = next((p[1] for p in parts or [] if isinstance(p, tuple)), None)
            if status != "OK" or raw is None:
                log.warning("could not fetch uid %s", uid)
                results.append((None, uid, False))
                continue
            try:
                msg = message_from_bytes(raw, policy=policy.default)
                email = message_to_email(msg, uid)
            except Exception:
                log.warning("could not convert uid %s", uid, exc_info=True)
                results.append((None, uid, True))
                continue
            log.debug(
                "uid=%s message_id=%s sender=%s subject=%s date=%s\n"
                "--- plain ---\n%s\n--- html ---\n%s",
                uid, email.message_id, email.sender, email.subject, email.date,
                email.plain, email.html)
            results.append((LoadedEmail(uid, email), uid, True))
        return results
