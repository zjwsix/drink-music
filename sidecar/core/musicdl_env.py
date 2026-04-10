from __future__ import annotations

import os
from pathlib import Path


def prepare_musicdl_env() -> None:
    """Force musicdl logs/cache into project-local writable dirs."""
    sidecar_root = Path(__file__).resolve().parents[1]
    local_root = sidecar_root / ".localapp"
    roaming_root = local_root / "Roaming"
    local_root.mkdir(parents=True, exist_ok=True)
    roaming_root.mkdir(parents=True, exist_ok=True)

    # musicdl uses platformdirs.user_log_dir(...) on Windows. Setting these envs avoids
    # restricted AppData locations in sandboxed/limited environments.
    os.environ["LOCALAPPDATA"] = str(local_root)
    os.environ["APPDATA"] = str(roaming_root)

    # Some platformdirs Windows resolvers bypass env vars. Monkey-patch its resolver
    # so musicdl logger always writes inside sidecar/.localapp.
    try:
        import platformdirs  # type: ignore

        def _local_user_log_dir(appname: str | None = None, appauthor: str | None = None, **_: object) -> str:
            base = local_root
            if appauthor:
                base = base / str(appauthor)
            if appname:
                base = base / str(appname)
            return str(base / "Logs")

        platformdirs.user_log_dir = _local_user_log_dir  # type: ignore[attr-defined]
    except Exception:
        pass
