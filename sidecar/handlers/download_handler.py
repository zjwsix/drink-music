from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

import requests

from core import errors
from core.musicdl_env import prepare_musicdl_env
from core.schema import done, failed, progress, started

_ALLOWED_SOURCES = {
    "QQMusicClient",
    "KuwoMusicClient",
    "MiguMusicClient",
    "QianqianMusicClient",
    "KugouMusicClient",
    "NeteaseMusicClient",
}


def _as_int(value: Any, default: int) -> int:
    return value if isinstance(value, int) else default


def _event_error(task_id: str | None, code: str, message: str):
    yield failed(task_id=task_id, code=code, message=message)


def _download_via_http(
    task_id: str,
    download_url: str,
    file_path: str,
    timeout_connect: int,
    timeout_read: int,
    verify_tls: bool,
) -> Iterator[Dict[str, Any]]:
    headers: Dict[str, str] = {}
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


def _extract_musicdl_file_path(downloaded: Any, fallback_path: Optional[str]) -> Optional[str]:
    candidates: List[str] = []

    if isinstance(downloaded, list):
        for item in downloaded:
            if hasattr(item, "save_path"):
                try:
                    candidates.append(str(item.save_path))
                except Exception:
                    pass
            elif isinstance(item, dict):
                for k in ("save_path", "_save_path"):
                    v = item.get(k)
                    if isinstance(v, str) and v:
                        candidates.append(v)

    if isinstance(fallback_path, str) and fallback_path:
        candidates.append(fallback_path)

    for path in candidates:
        if os.path.exists(path):
            return path
    return None


def _download_via_musicdl(
    task_id: str,
    source: str,
    raw_item: Dict[str, Any],
    song_name: str,
    work_dir: str,
    ext: str,
    timeout_connect: int,
    timeout_read: int,
    verify_tls: bool,
) -> Iterator[Dict[str, Any]]:
    prepare_musicdl_env()
    from musicdl import musicdl  # type: ignore
    from musicdl.modules.utils.data import SongInfo  # type: ignore

    source_item = dict(raw_item)
    source_item["source"] = source
    source_item["song_name"] = source_item.get("song_name") or song_name
    source_item["work_dir"] = work_dir
    source_item["ext"] = source_item.get("ext") or ext

    song_info = SongInfo.fromdict(source_item)

    init_cfg = {source: {"work_dir": work_dir, "disable_print": True}}
    request_overrides = {"timeout": (timeout_connect, timeout_read), "verify": verify_tls}

    client = musicdl.MusicClient(music_sources=[source], init_music_clients_cfg=init_cfg)
    source_client = client.music_clients[source]
    downloaded_song_infos = source_client.download(
        song_infos=[song_info],
        num_threadings=1,
        request_overrides=request_overrides,
        auto_supplement_song=True,
    )

    file_path = _extract_musicdl_file_path(downloaded_song_infos, getattr(song_info, "save_path", None))
    if not file_path:
        raise RuntimeError("musicdl download finished but output file not found")

    size_bytes = os.path.getsize(file_path) if os.path.exists(file_path) else 0
    yield progress(
        task_id=task_id,
        percent=100,
        downloaded_bytes=size_bytes,
        total_bytes=size_bytes,
        speed_bps=None,
        eta_sec=0,
    )
    yield done(task_id=task_id, file_path=file_path, size_bytes=size_bytes)


def handle_download(payload: Dict[str, Any]) -> Iterator[Dict[str, Any]]:
    task_id = payload.get("task_id")
    if not isinstance(task_id, str) or not (1 <= len(task_id) <= 64):
        yield from _event_error(None, errors.INVALID_PARAM, "task_id is required and must be 1-64 chars")
        return

    item = payload.get("item")
    if not isinstance(item, dict):
        yield from _event_error(task_id, errors.INVALID_PARAM, "item is required")
        return

    song_name = item.get("song_name")
    work_dir = item.get("work_dir")
    ext = item.get("ext") or "mp3"
    download_url = item.get("download_url")
    source = item.get("source")
    raw_item = item.get("raw") if isinstance(item.get("raw"), dict) else None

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
    fallback_file_path = str(Path(work_dir) / f"{safe_name}.{ext}")

    if (not overwrite) and os.path.exists(fallback_file_path):
        yield from _event_error(task_id, errors.FILE_WRITE_FAILED, "target file already exists")
        return

    yield started(task_id)

    try:
        if isinstance(raw_item, dict) and isinstance(source, str) and source in _ALLOWED_SOURCES:
            try:
                yield from _download_via_musicdl(
                    task_id=task_id,
                    source=source,
                    raw_item=raw_item,
                    song_name=song_name,
                    work_dir=work_dir,
                    ext=ext,
                    timeout_connect=timeout_connect,
                    timeout_read=timeout_read,
                    verify_tls=verify_tls,
                )
                return
            except Exception:
                # Fallback to direct URL download if musicdl path fails.
                pass

        if not isinstance(download_url, str) or not download_url:
            yield from _event_error(task_id, errors.INVALID_PARAM, "item.download_url is required")
            return

        yield from _download_via_http(
            task_id=task_id,
            download_url=download_url,
            file_path=fallback_file_path,
            timeout_connect=timeout_connect,
            timeout_read=timeout_read,
            verify_tls=verify_tls,
        )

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
