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

export interface Playlist {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
}

export interface PlaylistTrack {
  id: string;
  playlist_id: string;
  track_uid: string;
  track_json: any;
  position: number;
  created_at: number;
}

export interface AppSettings {
  cache_dir: string;
  download_dir: string;
}

export interface PlaybackResolveResult {
  play_url: string;
  from_cache: boolean;
  cache_path: string;
  cache_key: string;
  caching_started: boolean;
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

export function playlistList() {
  debugLog("ipc", "invoke playlist_list request");
  return invoke<Playlist[]>("playlist_list")
    .then((resp) => {
      debugLog("ipc", "invoke playlist_list response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_list error", err);
      throw err;
    });
}

export function playlistCreate(name: string) {
  debugLog("ipc", "invoke playlist_create request", { name });
  return invoke<Playlist>("playlist_create", { name })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_create response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_create error", err);
      throw err;
    });
}

export function playlistRename(id: string, name: string) {
  debugLog("ipc", "invoke playlist_rename request", { id, name });
  return invoke<Playlist>("playlist_rename", { id, name })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_rename response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_rename error", err);
      throw err;
    });
}

export function playlistDelete(id: string) {
  debugLog("ipc", "invoke playlist_delete request", { id });
  return invoke<{ id: string; deleted: boolean }>("playlist_delete", { id })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_delete response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_delete error", err);
      throw err;
    });
}

export function playlistTracks(playlistId: string) {
  debugLog("ipc", "invoke playlist_tracks request", { playlistId });
  return invoke<PlaylistTrack[]>("playlist_tracks", { playlistId })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_tracks response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_tracks error", err);
      throw err;
    });
}

export function playlistAddTrack(playlistId: string, trackItem: any) {
  debugLog("ipc", "invoke playlist_add_track request", { playlistId });
  return invoke<PlaylistTrack>("playlist_add_track", { playlistId, trackItem })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_add_track response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_add_track error", err);
      throw err;
    });
}

export function playlistRemoveTrack(playlistId: string, trackUid: string) {
  debugLog("ipc", "invoke playlist_remove_track request", { playlistId, trackUid });
  return invoke<{ removed: boolean }>("playlist_remove_track", { playlistId, trackUid })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_remove_track response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_remove_track error", err);
      throw err;
    });
}

export function playlistMoveTrack(playlistId: string, trackUid: string, toIndex: number) {
  debugLog("ipc", "invoke playlist_move_track request", { playlistId, trackUid, toIndex });
  return invoke<{ moved: boolean }>("playlist_move_track", { playlistId, trackUid, toIndex })
    .then((resp) => {
      debugLog("ipc", "invoke playlist_move_track response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke playlist_move_track error", err);
      throw err;
    });
}

export function settingsGet() {
  debugLog("ipc", "invoke settings_get request");
  return invoke<AppSettings>("settings_get")
    .then((resp) => {
      debugLog("ipc", "invoke settings_get response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke settings_get error", err);
      throw err;
    });
}

export function settingsSave(cacheDir: string, downloadDir: string) {
  debugLog("ipc", "invoke settings_save request", { cacheDir, downloadDir });
  return invoke<AppSettings>("settings_save", { cacheDir, downloadDir })
    .then((resp) => {
      debugLog("ipc", "invoke settings_save response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke settings_save error", err);
      throw err;
    });
}

export function resolvePlaybackUrl(item: any) {
  debugLog("ipc", "invoke resolve_playback_url request", item);
  return invoke<PlaybackResolveResult>("resolve_playback_url", { item })
    .then((resp) => {
      debugLog("ipc", "invoke resolve_playback_url response", resp);
      return resp;
    })
    .catch((err) => {
      debugLog("ipc", "invoke resolve_playback_url error", err);
      throw err;
    });
}
