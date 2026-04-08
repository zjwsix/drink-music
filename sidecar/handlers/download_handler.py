from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any, Dict, Iterator

import requests

from core import errors
from core.schema import done, failed, progress, started


def _as_int(value: Any, default: int) -> int:
    return value if isinstance(value, int) else default


def _event_error(task_id: str | None, code: str, message: str):
    yield failed(task_id=task_id, code=code, message=message)


def handle_download(payload: Dict[str, Any]) -> Iterator[Dict[str, Any]]:
    task_id = payload.get("task_id")
    if not isinstance(task_id, str) or not (1 <= len(task_id) <= 64):
        yield from _event_error(None, errors.INVALID_PARAM, "task_id is required and must be 1-64 chars")
        return

    item = payload.get("item")
    if not isinstance(item, dict):
        yield from _event_error(task_id, errors.INVALID_PARAM, "item is required")
        return

    download_url = item.get("download_url")
    song_name = item.get("song_name")
    work_dir = item.get("work_dir")
    ext = item.get("ext") or "mp3"
    if not isinstance(download_url, str) or not download_url:
        yield from _event_error(task_id, errors.INVALID_PARAM, "item.download_url is required")
        return
    if not isinstance(song_name, str) or not song_name:
        yield from _event_error(task_id, errors.INVALID_PARAM, "item.song_name is required")
        return
    if not isinstance(work_dir, str) or not work_dir:
        yield from _event_error(task_id, errors.INVALID_PARAM, "item.work_dir is required")
        return

    timeout_connect = _as_int(payload.get("timeout_connect_sec"), 10)
    timeout_read = _as_int(payload.get("timeout_read_sec"), 30)
    overwrite = payload.get("overwrite", False) is True
    verify_tls = payload.get("verify_tls", True) is not False

    try:
        Path(work_dir).mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        yield from _event_error(task_id, errors.TARGET_PATH_INVALID, str(exc))
        return

    safe_name = "".join(c for c in song_name.strip() if c not in '<>:"/\\|?*').strip() or "unknown"
    file_path = str(Path(work_dir) / f"{safe_name}.{ext}")

    if (not overwrite) and os.path.exists(file_path):
        yield from _event_error(task_id, errors.FILE_WRITE_FAILED, "target file already exists")
        return

    headers = {}
    try:
        yield started(task_id)
        with requests.get(
            download_url,
            stream=True,
            timeout=(timeout_connect, timeout_read),
            verify=verify_tls,
            headers=headers,
        ) as resp:
            if resp.status_code >= 400:
                yield from _event_error(task_id, errors.DOWNLOAD_FAILED, f"http status {resp.status_code}")
                return

            total_bytes = None
            if resp.headers.get("content-length", "").isdigit():
                total_bytes = int(resp.headers["content-length"])

            downloaded = 0
            last_t = time.time()
            last_b = 0
            with open(file_path, "wb") as fp:
                for chunk in resp.iter_content(chunk_size=64 * 1024):
                    if not chunk:
                        continue
                    fp.write(chunk)
                    downloaded += len(chunk)

                    now = time.time()
                    dt = max(now - last_t, 0.001)
                    speed = int((downloaded - last_b) / dt)
                    last_t = now
                    last_b = downloaded

                    if total_bytes and total_bytes > 0:
                        pct = int(downloaded * 100 / total_bytes)
                        eta = int((total_bytes - downloaded) / speed) if speed > 0 else None
                    else:
                        pct = None
                        eta = None

                    yield progress(
                        task_id=task_id,
                        percent=pct,
                        downloaded_bytes=downloaded,
                        total_bytes=total_bytes,
                        speed_bps=speed,
                        eta_sec=eta,
                    )

            yield done(task_id=task_id, file_path=file_path, size_bytes=downloaded)

    except requests.exceptions.SSLError as exc:
        yield from _event_error(task_id, errors.TLS_VERIFY_FAILED, str(exc))
    except requests.exceptions.Timeout as exc:
        yield from _event_error(task_id, errors.NETWORK_TIMEOUT, str(exc))
    except requests.exceptions.RequestException as exc:
        yield from _event_error(task_id, errors.DOWNLOAD_FAILED, str(exc))
    except OSError as exc:
        yield from _event_error(task_id, errors.FILE_WRITE_FAILED, str(exc))
    except Exception as exc:
        yield from _event_error(task_id, errors.INTERNAL_ERROR, str(exc))
