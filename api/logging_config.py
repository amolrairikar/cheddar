"""Application logging: a ``cheddar`` logger on stderr and a quiet /health."""

from __future__ import annotations

import logging

ROOT_NAME = "cheddar"
_FORMAT = "%(levelname)s:     %(name)s - %(message)s"


def get_logger(name: str | None = None) -> logging.Logger:
    """The ``cheddar`` logger, or its child ``cheddar.<name>``."""
    return logging.getLogger(f"{ROOT_NAME}.{name}" if name else ROOT_NAME)


class _HealthAccessFilter(logging.Filter):
    """Drops uvicorn access records for ``GET /health``; keeps everything else."""

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        if isinstance(args, tuple) and len(args) >= 3:
            return not (args[1] == "GET" and str(args[2]).split("?", 1)[0] == "/health")
        return True


def configure_logging() -> None:
    """Idempotent: safe to call on reload or from several test modules."""
    logger = get_logger()
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter(_FORMAT))
        logger.addHandler(handler)
    access = logging.getLogger("uvicorn.access")
    if not any(isinstance(f, _HealthAccessFilter) for f in access.filters):
        access.addFilter(_HealthAccessFilter())
