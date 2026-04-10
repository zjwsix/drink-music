from __future__ import annotations

import concurrent.futures
import os
import uuid
from typing import Any, Dict, Iterable, List

from core import errors
from core.musicdl_env import prepare_musicdl_env
from core.schema import err, ok


_ALLOWED_SOURCES = {
    "QQMusicClient",
    "KuwoMusicClient",
    "MiguMusicClient",
    "QianqianMusicClient",
    "KugouMusicClient",
    "NeteaseMusicClient",
}


def _pick(item: Dict[str, Any], *keys: str, default: Any = "") -> Any:
    for k in keys:
        v = item.get(k)
        if v is not None and v != "":
            return v
    return default


def _to_plain_item(item: Any) -> Dict[str, Any]:
    if isinstance(item, dict):
        return item
    if hasattr(item, "todict") and callable(getattr(item, "todict")):
        try:
            obj = item.todict()
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
    if hasattr(item, "__dict__"):
        try:
            obj = dict(item.__dict__)
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
    return {}


def _normalize_item(item: Dict[str, Any], source: str, work_dir: str) -> Dict[str, Any]:
    return {
        "item_id": str(uuid.uuid4()),
        "source": str(_pick(item, "source", "music_source", default=source)),
        "song_name": str(_pick(item, "song_name", "title", "name", default="")),
        "singers": str(_pick(item, "singers", "singer", "artist", "artists", default="")),
        "album": str(_pick(item, "album", "album_name", default="")),
        "duration": str(_pick(item, "duration", "time_interval", "length", default="")),
        "file_size": str(_pick(item, "file_size", "size", default="")),
        "download_url": str(_pick(item, "download_url", "url", default="")),
        "ext": str(_pick(item, "ext", "suffix", default="mp3")),
        "work_dir": work_dir,
        "raw": item,
    }


def _iter_items(search_result: Any) -> Iterable[Dict[str, Any]]:
    if isinstance(search_result, dict):
        for v in search_result.values():
            if isinstance(v, list):
                for item in v:
                    obj = _to_plain_item(item)
                    if obj:
                        yield obj
    elif isinstance(search_result, list):
        for item in search_result:
            obj = _to_plain_item(item)
            if obj:
                yield obj


def _run_search_one_source(keyword: str, source: str) -> Dict[str, Any]:
    prepare_musicdl_env()
    # Keep import local to avoid startup cost for non-search actions.
    from musicdl import musicdl  # type: ignore

    client = musicdl.MusicClient(music_sources=[source])
    result = client.search(keyword=keyword)
    return {"source": source, "result": result}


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
        items: List[Dict[str, Any]] = []
        source_count: Dict[str, int] = {}

        with concurrent.futures.ThreadPoolExecutor(max_workers=min(len(valid_sources), 6)) as pool:
            futures = [pool.submit(_run_search_one_source, keyword, source) for source in valid_sources]
            done, not_done = concurrent.futures.wait(futures, timeout=timeout_sec)

            for f in not_done:
                f.cancel()

            for f in done:
                try:
                    one = f.result()
                    source = str(one.get("source", ""))
                    count = source_count.get(source, 0)
                    for raw in _iter_items(one.get("result")):
                        if count >= limit_per_source:
                            break
                        items.append(_normalize_item(raw, source=source, work_dir=work_dir))
                        count += 1
                    source_count[source] = count
                except Exception:
                    # Single-source failure should not fail all search results.
                    continue

        if not items and not done:
            return err(errors.SEARCH_TIMEOUT, "search timeout", request_id, protocol_version=protocol_version)

        return ok({"items": items, "total": len(items)}, request_id=request_id, protocol_version=protocol_version)
    except concurrent.futures.TimeoutError:
        return err(errors.SEARCH_TIMEOUT, "search timeout", request_id, protocol_version=protocol_version)
    except Exception as exc:
        return err(errors.SEARCH_FAILED, str(exc), request_id, protocol_version=protocol_version)
