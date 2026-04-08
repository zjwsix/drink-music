from __future__ import annotations

import platform
import sys

from core.schema import ok


def handle_health(request_id: str, protocol_version: str):
    try:
        import musicdl  # type: ignore

        _ = musicdl
        musicdl_available = True
    except Exception:
        musicdl_available = False

    data = {
        "worker_version": "1.0.0",
        "python_version": platform.python_version(),
        "musicdl_available": musicdl_available,
        "platform": "windows" if sys.platform.startswith("win") else sys.platform,
    }
    return ok(data=data, request_id=request_id, protocol_version=protocol_version)
