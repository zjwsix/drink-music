use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::thread;

use serde::Serialize;
use serde_json::Value;
use sha1::{Digest, Sha1};
use tauri::AppHandle;

use crate::commands::settings::load_settings;
use crate::models::dto::{DownloadItem, DownloadRequest, Envelope};
use crate::models::error::{AppError, ErrorPayload};
use crate::services::sidecar;

#[derive(Debug, Serialize, Clone)]
pub struct PlaybackResolveResult {
    pub play_url: String,
    pub from_cache: bool,
    pub cache_path: String,
    pub cache_key: String,
    pub caching_started: bool,
}

fn inflight_keys() -> &'static Mutex<HashSet<String>> {
    static INFLIGHT: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    INFLIGHT.get_or_init(|| Mutex::new(HashSet::new()))
}

fn try_mark_inflight(key: &str) -> bool {
    let mut lock = inflight_keys().lock().expect("playback cache inflight lock poisoned");
    if lock.contains(key) {
        return false;
    }
    lock.insert(key.to_string());
    true
}

fn unmark_inflight(key: &str) {
    let mut lock = inflight_keys().lock().expect("playback cache inflight lock poisoned");
    lock.remove(key);
}

fn str_field(obj: &Value, key: &str) -> String {
    obj.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
        .to_string()
}

fn sanitize_ext(input: &str) -> String {
    let filtered: String = input
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    if filtered.is_empty() {
        "mp3".to_string()
    } else {
        filtered
    }
}

fn cache_key_of(item: &Value) -> String {
    let source = str_field(item, "source");
    let song_name = str_field(item, "song_name");
    let singers = str_field(item, "singers");
    let album = str_field(item, "album");
    let download_url = str_field(item, "download_url");
    let key = format!(
        "{}|{}|{}|{}|{}",
        source, song_name, singers, album, download_url
    );
    let mut hasher = Sha1::new();
    hasher.update(key.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn cache_file_path(cache_dir: &str, cache_key: &str, ext: &str) -> PathBuf {
    PathBuf::from(cache_dir).join(format!("{}.{}", cache_key, ext))
}

fn spawn_cache_download(
    cache_key: String,
    cache_dir: String,
    ext: String,
    source: String,
    singers: String,
    download_url: String,
) {
    thread::spawn(move || {
        let task_id = format!("cache_{}", &cache_key[..12]);
        let req = DownloadRequest {
            task_id,
            item: DownloadItem {
                // Use deterministic file naming in sidecar fallback path.
                song_name: cache_key.clone(),
                source,
                singers,
                download_url,
                ext,
                work_dir: cache_dir,
                // Keep None so sidecar uses HTTP download path (deterministic target file path).
                raw: None,
            },
            timeout_connect_sec: Some(10),
            timeout_read_sec: Some(30),
            overwrite: Some(false),
            verify_tls: Some(true),
        };

        let payload = match serde_json::to_string(&Envelope {
            protocol_version: "v1".to_string(),
            request_id: uuid::Uuid::new_v4().to_string(),
            payload: req,
        }) {
            Ok(v) => v,
            Err(e) => {
                eprintln!("[drink-music][playback_cache] serialize failed: {}", e);
                unmark_inflight(&cache_key);
                return;
            }
        };

        let mut child = match sidecar::spawn_download(payload) {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[drink-music][playback_cache] spawn sidecar failed: {}", e);
                unmark_inflight(&cache_key);
                return;
            }
        };

        if let Err(e) = sidecar::read_download_events(&mut child) {
            eprintln!("[drink-music][playback_cache] cache download failed: {}", e);
        }

        unmark_inflight(&cache_key);
    });
}

#[tauri::command]
pub fn resolve_playback_url(
    app: AppHandle,
    item: Value,
) -> Result<PlaybackResolveResult, ErrorPayload> {
    if !item.is_object() {
        return Err(AppError::Business {
            code: "INVALID_PARAM".to_string(),
            message: "item must be object".to_string(),
        }
        .payload());
    }

    let download_url = str_field(&item, "download_url");
    if download_url.is_empty() {
        return Err(AppError::Business {
            code: "INVALID_PARAM".to_string(),
            message: "item.download_url is required".to_string(),
        }
        .payload());
    }

    let settings = load_settings(&app).map_err(|e| e.payload())?;
    let cache_dir = settings.cache_dir;
    let ext = sanitize_ext(&str_field(&item, "ext"));
    let cache_key = cache_key_of(&item);
    let cache_path = cache_file_path(&cache_dir, &cache_key, &ext);
    let cache_path_text = cache_path.display().to_string();

    if cache_path.exists() {
        return Ok(PlaybackResolveResult {
            play_url: cache_path_text.clone(),
            from_cache: true,
            cache_path: cache_path_text,
            cache_key,
            caching_started: false,
        });
    }

    let source = str_field(&item, "source");
    let singers = str_field(&item, "singers");
    let mut caching_started = false;
    if try_mark_inflight(&cache_key) {
        caching_started = true;
        spawn_cache_download(
            cache_key.clone(),
            cache_dir,
            ext,
            source,
            singers,
            download_url.clone(),
        );
    }

    Ok(PlaybackResolveResult {
        play_url: download_url,
        from_cache: false,
        cache_path: cache_path_text,
        cache_key,
        caching_started,
    })
}
