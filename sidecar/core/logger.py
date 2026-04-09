"""Sidecar logger helper."""

from __future__ import annotations

import logging
import os
from pathlib import Path

_LOGGERS = {}


def _log_dir() -> Path:
    base = os.environ.get("APPDATA")
    if not base:
        base = str(Path.home())
    primary = Path(base) / "musicdlgui" / "logs"
    try:
        primary.mkdir(parents=True, exist_ok=True)
        return primary
    except Exception:
        fallback = Path.cwd() / ".logs"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


def get_logger(name: str) -> logging.Logger:
    if name in _LOGGERS:
        return _LOGGERS[name]

    logger = logging.getLogger(name)
    logger.setLevel(logging.INFO)

    if not logger.handlers:
        fmt = logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s")

        try:
            fh = logging.FileHandler(_log_dir() / "sidecar.log", encoding="utf-8")
            fh.setFormatter(fmt)
            logger.addHandler(fh)
        except Exception:
            fallback = Path.cwd() / ".logs"
            fallback.mkdir(parents=True, exist_ok=True)
            fh = logging.FileHandler(fallback / "sidecar.log", encoding="utf-8")
            fh.setFormatter(fmt)
            logger.addHandler(fh)

        sh = logging.StreamHandler()
        sh.setFormatter(fmt)
        logger.addHandler(sh)

    logger.propagate = False
    _LOGGERS[name] = logger
    return logger
