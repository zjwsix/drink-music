import { invoke } from "@tauri-apps/api/tauri";
import { listen, UnlistenFn } from "@tauri-apps/api/event";

export interface SearchRequest {
  keyword: string;
  sources: string[];
  limit_per_source?: number;
  timeout_sec?: number;
  work_dir?: string;
}

export interface DownloadRequest {
  task_id: string;
  item: any;
  timeout_connect_sec?: number;
  timeout_read_sec?: number;
  overwrite?: boolean;
  verify_tls?: boolean;
}

export interface RuntimeInfo {
  build_marker: string;
  cargo_manifest_dir: string;
  current_dir: string;
}

function debugLog(scope: string, message: string, data?: unknown) {
  const ts = new Date().toISOString();
  if (data === undefined) {
    console.log(`[drink-music][${scope}][${ts}] ${message}`);
    return;
  }
  console.log(`[drink-music][${scope}][${ts}] ${message}`, data);
}

export function searchMusic(req: SearchRequest) {
  debugLog("ipc", "invoke search_music request", req);
  return invoke("search_music", { req })
    .then((resp) => {
      debugLog("ipc", "invoke search_music response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke search_music error", err);
      throw err;
    });
}

export function startDownload(req: DownloadRequest) {
  debugLog("ipc", "invoke start_download request", req);
  return invoke("start_download", { req })
    .then((resp) => {
      debugLog("ipc", "invoke start_download response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke start_download error", err);
      throw err;
    });
}

export function cancelDownload(taskId: string) {
  debugLog("ipc", "invoke cancel_download request", { taskId });
  return invoke("cancel_download", { taskId })
    .then((resp) => {
      debugLog("ipc", "invoke cancel_download response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke cancel_download error", err);
      throw err;
    });
}

export async function onDownloadEvent(cb: (event: any) => void): Promise<UnlistenFn> {
  debugLog("ipc", "listen download_event registered");
  return listen("download_event", (event) => {
    debugLog("ipc", "listen download_event payload", event.payload);
    cb(event.payload);
  });
}

export function runtimeInfo() {
  debugLog("ipc", "invoke runtime_info request");
  return invoke<RuntimeInfo>("runtime_info")
    .then((resp) => {
      debugLog("ipc", "invoke runtime_info response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke runtime_info error", err);
      throw err;
    });
}
