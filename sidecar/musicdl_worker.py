from __future__ import annotations

import argparse
import json
import sys
from typing import Any, Dict

from core import errors
from core.logger import get_logger
from core.schema import PROTOCOL_VERSION, err, failed
from handlers.download_handler import handle_download
from handlers.health_handler import handle_health
from handlers.search_handler import handle_search

logger = get_logger("musicdl_worker")


def _force_utf8_stdio() -> None:
    # Ensure JSON output keeps UTF-8 across Windows code pages (CP936/GBK, etc.).
    try:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        if hasattr(sys.stderr, "reconfigure"):
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def _read_payload(raw: str) -> Dict[str, Any]:
    obj = json.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError("payload must be json object")
    return obj


def _print_json(data: Dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(data, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _print_jsonl(data: Dict[str, Any]) -> None:
    _print_json(data)


def main() -> int:
    _force_utf8_stdio()

    parser = argparse.ArgumentParser()
    parser.add_argument("--action", required=True)
    parser.add_argument("--payload", required=True)
    args = parser.parse_args()

    action = args.action.strip()
    logger.info("worker request received action=%s", action)

    try:
        env = _read_payload(args.payload)
    except Exception as exc:
        logger.exception("invalid payload action=%s", action)
        if action == "download":
            _print_jsonl(failed(None, errors.INVALID_PARAM, f"invalid payload: {exc}"))
            return 1
        _print_json(err(errors.INVALID_PARAM, f"invalid payload: {exc}", request_id="", protocol_version=PROTOCOL_VERSION))
        return 1

    protocol_version = env.get("protocol_version")
    request_id = env.get("request_id")
    payload = env.get("payload", {})

    if protocol_version != PROTOCOL_VERSION:
        if action == "download":
            task_id = payload.get("task_id") if isinstance(payload, dict) else None
            _print_jsonl(failed(task_id if isinstance(task_id, str) else None, errors.INVALID_PARAM, "protocol_version must be v1"))
            return 1
        _print_json(err(errors.INVALID_PARAM, "protocol_version must be v1", request_id=str(request_id or ""), protocol_version=PROTOCOL_VERSION))
        return 1

    if not isinstance(request_id, str) or not request_id:
        if action == "download":
            task_id = payload.get("task_id") if isinstance(payload, dict) else None
            _print_jsonl(failed(task_id if isinstance(task_id, str) else None, errors.INVALID_PARAM, "request_id is required"))
            return 1
        _print_json(err(errors.INVALID_PARAM, "request_id is required", request_id="", protocol_version=PROTOCOL_VERSION))
        return 1

    if not isinstance(payload, dict):
        if action == "download":
            _print_jsonl(failed(None, errors.INVALID_PARAM, "payload must be object"))
            return 1
        _print_json(err(errors.INVALID_PARAM, "payload must be object", request_id=request_id, protocol_version=PROTOCOL_VERSION))
        return 1

    try:
        if action == "health":
            logger.info("dispatch action=health request_id=%s", request_id)
            _print_json(handle_health(request_id=request_id, protocol_version=PROTOCOL_VERSION))
            return 0

        if action == "search":
            logger.info("dispatch action=search request_id=%s keyword=%s", request_id, payload.get("keyword"))
            _print_json(handle_search(payload=payload, request_id=request_id, protocol_version=PROTOCOL_VERSION))
            return 0

        if action == "download":
            logger.info("dispatch action=download request_id=%s task_id=%s", request_id, payload.get("task_id"))
            for event in handle_download(payload=payload):
                _print_jsonl(event)
                if event.get("event") == "download_error":
                    logger.warning("download failed task_id=%s message=%s", event.get("task_id"), event.get("message"))
                    return 1
            logger.info("download finished task_id=%s", payload.get("task_id"))
            return 0

        logger.warning("unsupported action=%s request_id=%s", action, request_id)
        _print_json(err(errors.UNSUPPORTED_ACTION, f"unsupported action: {action}", request_id=request_id, protocol_version=PROTOCOL_VERSION))
        return 1
    except Exception as exc:
        logger.exception("worker failed action=%s request_id=%s", action, request_id)
        if action == "download":
            task_id = payload.get("task_id") if isinstance(payload, dict) else None
            _print_jsonl(failed(task_id if isinstance(task_id, str) else None, errors.INTERNAL_ERROR, str(exc)))
            return 1
        _print_json(err(errors.INTERNAL_ERROR, str(exc), request_id=request_id, protocol_version=PROTOCOL_VERSION))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
