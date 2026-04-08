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

export function searchMusic(req: SearchRequest) {
  return invoke("search_music", { req });
}

export function startDownload(req: DownloadRequest) {
  return invoke("start_download", { req });
}

export function cancelDownload(taskId: string) {
  return invoke("cancel_download", { taskId });
}

export async function onDownloadEvent(cb: (event: any) => void): Promise<UnlistenFn> {
  return listen("download_event", (event) => cb(event.payload));
}
