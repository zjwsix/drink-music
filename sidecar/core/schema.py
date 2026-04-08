"""JSON schema helpers for sidecar protocol v1."""

from __future__ import annotations

import time
from typing import Any, Dict, Optional

PROTOCOL_VERSION = "v1"


def now_ms() -> int:
    return int(time.time() * 1000)


def ok(data: Any, request_id: str, protocol_version: str = PROTOCOL_VERSION) -> Dict[str, Any]:
    return {
        "ok": True,
        "code": "OK",
        "message": "success",
        "protocol_version": protocol_version,
        "request_id": request_id,
        "ts": now_ms(),
        "data": data,
    }


def err(
    code: str,
    message: str,
    request_id: str,
    detail: Optional[Any] = None,
    protocol_version: str = PROTOCOL_VERSION,
) -> Dict[str, Any]:
    data = None if detail is None else {"detail": detail}
    return {
        "ok": False,
        "code": code,
        "message": message,
        "protocol_version": protocol_version,
        "request_id": request_id,
        "ts": now_ms(),
        "data": data,
    }


def started(task_id: Optional[str]) -> Dict[str, Any]:
    return {"event": "download_started", "task_id": task_id, "ts": now_ms()}


def progress(
    task_id: Optional[str],
    percent: Optional[int],
    downloaded_bytes: int,
    total_bytes: Optional[int],
    speed_bps: Optional[int] = None,
    eta_sec: Optional[int] = None,
) -> Dict[str, Any]:
    return {
        "event": "download_progress",
        "task_id": task_id,
        "percent": percent,
        "downloaded_bytes": downloaded_bytes,
        "total_bytes": total_bytes,
        "speed_bps": speed_bps,
        "eta_sec": eta_sec,
        "ts": now_ms(),
    }


def done(task_id: Optional[str], file_path: str, size_bytes: int) -> Dict[str, Any]:
    return {
        "event": "download_done",
        "task_id": task_id,
        "file_path": file_path,
        "size_bytes": size_bytes,
        "ts": now_ms(),
    }


def failed(task_id: Optional[str], code: str, message: str) -> Dict[str, Any]:
    return {
        "event": "download_error",
        "task_id": task_id,
        "code": code,
        "message": message,
        "ts": now_ms(),
    }
