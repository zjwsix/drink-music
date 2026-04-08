from __future__ import annotations

import concurrent.futures
import os
import uuid
from typing import Any, Dict, List

from core import errors
from core.schema import err, ok


_ALLOWED_SOURCES = {
    "QQMusicClient",
    "KuwoMusicClient",
    "MiguMusicClient",
    "QianqianMusicClient",
    "KugouMusicClient",
    "NeteaseMusicClient",
}


def _normalize_item(item: Dict[str, Any], work_dir: str) -> Dict[str, Any]:
    return {
        "item_id": str(uuid.uuid4()),
        "source": item.get("source", ""),
        "song_name": item.get("song_name", ""),
        "singers": item.get("singers", ""),
        "album": item.get("album", ""),
        "duration": item.get("duration", ""),
        "file_size": item.get("file_size", ""),
        "download_url": item.get("download_url", ""),
        "ext": item.get("ext", "mp3"),
        "work_dir": work_dir,
    }


def _run_search(keyword: str, sources: List[str]):
    from musicdl import musicdl  # type: ignore

    client = musicdl.MusicClient(music_sources=sources)
    return client.search(keyword=keyword)


def handle_search(payload: Dict[str, Any], request_id: str, protocol_version: str):
    keyword = str(payload.get("keyword", "")).strip()
    sources = payload.get("sources")
    if not keyword:
        return err(errors.INVALID_PARAM, "keyword is required", request_id, protocol_version=protocol_version)

    if not isinstance(sources, list) or not sources:
        return err(errors.NO_SOURCE_SELECTED, "at least one source is required", request_id, protocol_version=protocol_version)

    valid_sources = [s for s in sources if isinstance(s, str) and s in _ALLOWED_SOURCES]
    if not valid_sources:
        return err(errors.NO_SOURCE_SELECTED, "no valid source selected", request_id, protocol_version=protocol_version)

    timeout_sec = payload.get("timeout_sec", 20)
    if not isinstance(timeout_sec, int) or timeout_sec < 5 or timeout_sec > 120:
        return err(errors.INVALID_PARAM, "timeout_sec must be in range [5,120]", request_id, protocol_version=protocol_version)

    work_dir = str(payload.get("work_dir") or "")
    if not work_dir:
        work_dir = os.path.join(os.path.expanduser("~"), "Music")

    limit_per_source = payload.get("limit_per_source", 20)
    if not isinstance(limit_per_source, int) or limit_per_source < 1 or limit_per_source > 100:
        return err(errors.INVALID_PARAM, "limit_per_source must be in range [1,100]", request_id, protocol_version=protocol_version)

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(_run_search, keyword, valid_sources)
            results = future.result(timeout=timeout_sec)

        items = []
        for _, source_items in (results or {}).items():
            if not isinstance(source_items, list):
                continue
            for raw in source_items[:limit_per_source]:
                if isinstance(raw, dict):
                    items.append(_normalize_item(raw, work_dir))

        return ok({"items": items, "total": len(items)}, request_id=request_id, protocol_version=protocol_version)
    except concurrent.futures.TimeoutError:
        return err(errors.SEARCH_TIMEOUT, "search timeout", request_id, protocol_version=protocol_version)
    except Exception as exc:
        return err(errors.SEARCH_FAILED, str(exc), request_id, protocol_version=protocol_version)
