use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_dialog::DialogExt;
use tokio::{fs::File, io::AsyncWriteExt};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageDefaults {
    pub download_dir: String,
    pub cache_dir: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryValidationResult {
    pub path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadTrackResult {
    pub saved_path: String,
    pub file_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressPayload {
    pub download_id: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub progress: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectDirectoryResult {
    pub path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheReadResult {
    pub found: bool,
    pub value: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheStatsResult {
    pub root_path: String,
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioCacheLookupResult {
    pub hit: bool,
    pub path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnsureAudioCacheResult {
    pub path: String,
    pub cache_hit: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AudioCacheIndexEntry {
    key: String,
    relative_path: String,
    size: u64,
    last_accessed_at: u64,
}

const AUDIO_CACHE_NAMESPACE: &str = "audio";
const AUDIO_CACHE_INDEX_FILE: &str = "audio-index.json";

fn resolve_default_download_dir() -> PathBuf {
    dirs::download_dir()
        .or_else(|| dirs::home_dir().map(|home| home.join("Downloads")))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn resolve_default_cache_dir() -> PathBuf {
    dirs::cache_dir()
        .map(|dir| dir.join("drink-music"))
        .unwrap_or_else(|| PathBuf::from(".").join(".drink-music-cache"))
}

fn sanitize_segment(value: &str) -> String {
    let trimmed = value.trim();
    let sanitized: String = trimmed
        .chars()
        .map(|ch| match ch {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let collapsed = sanitized.trim_matches(['.', ' ']).trim();
    if collapsed.is_empty() {
        "unknown".to_string()
    } else {
        collapsed.to_string()
    }
}

fn infer_extension(url: &str) -> String {
    let without_query = url.split('?').next().unwrap_or(url);
    let ext = Path::new(without_query)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "mp3" | "flac" | "wav" | "m4a" | "aac" | "ogg" | "ape" => ext,
        _ => "mp3".to_string(),
    }
}

fn ensure_directory_exists(path: &Path) -> Result<PathBuf, String> {
    if path.as_os_str().is_empty() {
        return Err("directory path is empty".to_string());
    }

    fs::create_dir_all(path).map_err(|error| format!("create directory failed: {error}"))?;
    if !path.is_dir() {
        return Err("target path is not a directory".to_string());
    }

    path.canonicalize()
        .or_else(|_| Ok(path.to_path_buf()))
        .map_err(|error: std::io::Error| format!("canonicalize directory failed: {error}"))
}

fn resolve_cache_root(cache_dir: Option<String>) -> Result<PathBuf, String> {
    match cache_dir {
        Some(value) if !value.trim().is_empty() => ensure_directory_exists(Path::new(value.trim())),
        _ => ensure_directory_exists(&resolve_default_cache_dir()),
    }
}

fn cache_file_path(root: &Path, namespace: &str, key: &str) -> Result<PathBuf, String> {
    let namespace_segment = sanitize_segment(namespace);
    let namespace_dir = root.join(namespace_segment);
    fs::create_dir_all(&namespace_dir).map_err(|error| format!("create cache namespace failed: {error}"))?;

    let mut hasher = Sha256::new();
    hasher.update(key.as_bytes());
    let hashed = format!("{:x}", hasher.finalize());
    Ok(namespace_dir.join(format!("{hashed}.cache")))
}

fn accumulate_cache_stats(path: &Path) -> Result<(u64, u64), String> {
    if !path.exists() {
        return Ok((0, 0));
    }

    let mut file_count = 0_u64;
    let mut total_bytes = 0_u64;
    for entry in fs::read_dir(path).map_err(|error| format!("read cache dir failed: {error}"))? {
        let entry = entry.map_err(|error| format!("iterate cache dir failed: {error}"))?;
        let entry_path = entry.path();
        let metadata = entry
            .metadata()
            .map_err(|error| format!("read cache metadata failed: {error}"))?;
        if metadata.is_dir() {
            let (nested_count, nested_bytes) = accumulate_cache_stats(&entry_path)?;
            file_count += nested_count;
            total_bytes += nested_bytes;
        } else if metadata.is_file() {
            file_count += 1;
            total_bytes += metadata.len();
        }
    }
    Ok((file_count, total_bytes))
}

fn next_available_file_path(dir: &Path, base_name: &str, ext: &str) -> PathBuf {
    let mut candidate = dir.join(format!("{base_name}.{ext}"));
    let mut index = 1;
    while candidate.exists() {
        candidate = dir.join(format!("{base_name} ({index}).{ext}"));
        index += 1;
    }
    candidate
}

fn now_unix_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

fn audio_cache_namespace_dir(root: &Path) -> Result<PathBuf, String> {
    let dir = root.join(AUDIO_CACHE_NAMESPACE);
    fs::create_dir_all(&dir).map_err(|error| format!("create audio cache dir failed: {error}"))?;
    Ok(dir)
}

fn audio_cache_index_path(root: &Path) -> PathBuf {
    root.join(AUDIO_CACHE_INDEX_FILE)
}

fn load_audio_cache_index(root: &Path) -> Result<Vec<AudioCacheIndexEntry>, String> {
    let path = audio_cache_index_path(root);
    if !path.exists() {
        return Ok(Vec::new());
    }

    let content = fs::read_to_string(&path).map_err(|error| format!("read audio cache index failed: {error}"))?;
    let entries = serde_json::from_str::<Vec<AudioCacheIndexEntry>>(&content)
        .map_err(|error| format!("parse audio cache index failed: {error}"))?;

    Ok(entries
        .into_iter()
        .filter(|entry| !entry.key.trim().is_empty() && !entry.relative_path.trim().is_empty())
        .filter(|entry| root.join(&entry.relative_path).exists())
        .collect())
}

fn save_audio_cache_index(root: &Path, entries: &[AudioCacheIndexEntry]) -> Result<(), String> {
    let content = serde_json::to_string(entries).map_err(|error| format!("serialize audio cache index failed: {error}"))?;
    fs::write(audio_cache_index_path(root), content).map_err(|error| format!("write audio cache index failed: {error}"))
}

fn hashed_audio_cache_file_path(root: &Path, key: &str, url: &str) -> Result<(PathBuf, String), String> {
    let namespace_dir = audio_cache_namespace_dir(root)?;
    let mut hasher = Sha256::new();
    hasher.update(key.as_bytes());
    let hashed = format!("{:x}", hasher.finalize());
    let ext = infer_extension(url);
    let relative_path = format!("{AUDIO_CACHE_NAMESPACE}/{hashed}.{ext}");
    Ok((namespace_dir.join(format!("{hashed}.{ext}")), relative_path))
}

fn enforce_audio_cache_limit(root: &Path, entries: &mut Vec<AudioCacheIndexEntry>, max_bytes: Option<u64>) -> Result<(), String> {
    let Some(limit) = max_bytes.filter(|value| *value > 0) else {
        return Ok(());
    };

    let mut total_bytes = entries.iter().map(|entry| entry.size).sum::<u64>();
    if total_bytes <= limit {
        return Ok(());
    }

    entries.sort_by_key(|entry| entry.last_accessed_at);

    while total_bytes > limit && entries.len() > 1 {
        let evicted = entries.remove(0);
        let target = root.join(&evicted.relative_path);
        if target.exists() {
            if let Err(error) = fs::remove_file(&target) {
                return Err(format!("remove cached audio failed: {error}"));
            }
        }
        total_bytes = total_bytes.saturating_sub(evicted.size);
    }

    Ok(())
}

#[tauri::command]
pub fn get_storage_defaults() -> Result<StorageDefaults, String> {
    let download_dir = ensure_directory_exists(&resolve_default_download_dir())?;
    let cache_dir = ensure_directory_exists(&resolve_default_cache_dir())?;
    Ok(StorageDefaults {
        download_dir: download_dir.to_string_lossy().to_string(),
        cache_dir: cache_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn validate_directory(path: String) -> Result<DirectoryValidationResult, String> {
    let normalized = ensure_directory_exists(Path::new(path.trim()))?;
    Ok(DirectoryValidationResult {
        path: normalized.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub async fn select_directory<R: Runtime>(
    app: AppHandle<R>,
    current_path: Option<String>,
) -> Result<SelectDirectoryResult, String> {
    let app_for_dialog = app.clone();
    let selected = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_for_dialog.dialog().file();
        if let Some(path) = current_path.as_ref().filter(|value| !value.trim().is_empty()) {
            builder = builder.set_directory(path);
        }
        builder.blocking_pick_folder()
    })
    .await
    .map_err(|error| format!("select directory task failed: {error}"))?;

    let path = selected.and_then(|value| value.into_path().ok());
    Ok(SelectDirectoryResult {
        path: path.map(|value| value.to_string_lossy().to_string()),
    })
}

#[tauri::command]
pub fn read_cache_text(
    cache_dir: Option<String>,
    namespace: String,
    key: String,
) -> Result<CacheReadResult, String> {
    let root = resolve_cache_root(cache_dir)?;
    let path = cache_file_path(&root, &namespace, &key)?;
    if !path.exists() {
        return Ok(CacheReadResult {
            found: false,
            value: None,
        });
    }

    let mut file = fs::File::open(&path).map_err(|error| format!("open cache file failed: {error}"))?;
    let mut content = String::new();
    file.read_to_string(&mut content)
        .map_err(|error| format!("read cache file failed: {error}"))?;

    Ok(CacheReadResult {
        found: true,
        value: Some(content),
    })
}

#[tauri::command]
pub fn write_cache_text(
    cache_dir: Option<String>,
    namespace: String,
    key: String,
    value: String,
) -> Result<(), String> {
    let root = resolve_cache_root(cache_dir)?;
    let path = cache_file_path(&root, &namespace, &key)?;
    fs::write(&path, value).map_err(|error| format!("write cache file failed: {error}"))?;
    Ok(())
}

#[tauri::command]
pub fn get_cache_stats(cache_dir: Option<String>) -> Result<CacheStatsResult, String> {
    let root = resolve_cache_root(cache_dir)?;
    let (file_count, total_bytes) = accumulate_cache_stats(&root)?;
    Ok(CacheStatsResult {
        root_path: root.to_string_lossy().to_string(),
        file_count,
        total_bytes,
    })
}

#[tauri::command]
pub fn clear_cache(cache_dir: Option<String>) -> Result<CacheStatsResult, String> {
    let root = resolve_cache_root(cache_dir)?;
    if root.exists() {
        for entry in fs::read_dir(&root).map_err(|error| format!("read cache dir failed: {error}"))? {
            let entry = entry.map_err(|error| format!("iterate cache dir failed: {error}"))?;
            let entry_path = entry.path();
            if entry_path.is_dir() {
                fs::remove_dir_all(&entry_path)
                    .map_err(|error| format!("remove cache directory failed: {error}"))?;
            } else if entry_path.is_file() {
                fs::remove_file(&entry_path).map_err(|error| format!("remove cache file failed: {error}"))?;
            }
        }
    }

    Ok(CacheStatsResult {
        root_path: root.to_string_lossy().to_string(),
        file_count: 0,
        total_bytes: 0,
    })
}

#[tauri::command]
pub fn resolve_cached_audio(cache_dir: Option<String>, key: String) -> Result<AudioCacheLookupResult, String> {
    let root = resolve_cache_root(cache_dir)?;
    let mut entries = load_audio_cache_index(&root)?;
    let now = now_unix_ms();

    if let Some(entry) = entries.iter_mut().find(|entry| entry.key == key) {
        let absolute = root.join(&entry.relative_path);
        if absolute.exists() {
            entry.last_accessed_at = now;
            save_audio_cache_index(&root, &entries)?;
            return Ok(AudioCacheLookupResult {
                hit: true,
                path: Some(absolute.to_string_lossy().to_string()),
            });
        }
    }

    entries.retain(|entry| root.join(&entry.relative_path).exists());
    save_audio_cache_index(&root, &entries)?;

    Ok(AudioCacheLookupResult {
        hit: false,
        path: None,
    })
}

#[tauri::command]
pub async fn ensure_audio_cache(
    cache_dir: Option<String>,
    key: String,
    url: String,
    max_bytes: Option<u64>,
) -> Result<EnsureAudioCacheResult, String> {
    let root = resolve_cache_root(cache_dir)?;
    let mut entries = load_audio_cache_index(&root)?;
    let now = now_unix_ms();

    if let Some(entry) = entries.iter_mut().find(|entry| entry.key == key) {
        let absolute = root.join(&entry.relative_path);
        if absolute.exists() {
            entry.last_accessed_at = now;
            save_audio_cache_index(&root, &entries)?;
            return Ok(EnsureAudioCacheResult {
                path: absolute.to_string_lossy().to_string(),
                cache_hit: true,
            });
        }
    }

    let response = reqwest::get(&url)
        .await
        .map_err(|error| format!("audio cache request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("audio cache request failed with status {}", response.status()));
    }

    let (target_file, relative_path) = hashed_audio_cache_file_path(&root, &key, &url)?;
    let mut file = File::create(&target_file)
        .await
        .map_err(|error| format!("create cached audio file failed: {error}"))?;
    let mut stream = response.bytes_stream();
    let mut written_bytes = 0_u64;

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| format!("read cached audio chunk failed: {error}"))?;
        file.write_all(&chunk)
            .await
            .map_err(|error| format!("write cached audio chunk failed: {error}"))?;
        written_bytes += chunk.len() as u64;
    }

    file.flush()
        .await
        .map_err(|error| format!("flush cached audio file failed: {error}"))?;

    entries.retain(|entry| entry.key != key && root.join(&entry.relative_path).exists());
    entries.push(AudioCacheIndexEntry {
        key,
        relative_path,
        size: written_bytes,
        last_accessed_at: now,
    });

    enforce_audio_cache_limit(&root, &mut entries, max_bytes)?;
    save_audio_cache_index(&root, &entries)?;

    Ok(EnsureAudioCacheResult {
        path: target_file.to_string_lossy().to_string(),
        cache_hit: false,
    })
}

#[tauri::command]
pub fn reveal_path(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("path is empty".to_string());
    }

    let target = PathBuf::from(trimmed);
    if !target.exists() {
        return Err("path does not exist".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let status = Command::new("explorer")
            .args(["/select,", trimmed])
            .status()
            .map_err(|error| format!("open explorer failed: {error}"))?;
        if !status.success() {
            return Err("explorer returned non-zero status".to_string());
        }
    }

    #[cfg(target_os = "macos")]
    {
        let status = Command::new("open")
            .args(["-R", trimmed])
            .status()
            .map_err(|error| format!("open finder failed: {error}"))?;
        if !status.success() {
            return Err("finder returned non-zero status".to_string());
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let dir = if target.is_dir() {
            target
        } else {
            target
                .parent()
                .map(Path::to_path_buf)
                .ok_or_else(|| "cannot resolve parent directory".to_string())?
        };
        let status = Command::new("xdg-open")
            .arg(dir)
            .status()
            .map_err(|error| format!("open directory failed: {error}"))?;
        if !status.success() {
            return Err("directory opener returned non-zero status".to_string());
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn download_track(
    app: AppHandle,
    download_id: Option<String>,
    url: String,
    title: String,
    artist: String,
    download_dir: Option<String>,
) -> Result<DownloadTrackResult, String> {
    let target_dir = match download_dir {
        Some(value) if !value.trim().is_empty() => ensure_directory_exists(Path::new(value.trim()))?,
        _ => ensure_directory_exists(&resolve_default_download_dir())?,
    };

    let response = reqwest::get(&url)
        .await
        .map_err(|error| format!("download request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("download request failed with status {}", response.status()));
    }

    let base_name = format!("{} - {}", sanitize_segment(&artist), sanitize_segment(&title));
    let extension = infer_extension(&url);
    let target_file = next_available_file_path(&target_dir, &base_name, &extension);
    let mut file = File::create(&target_file)
        .await
        .map_err(|error| format!("create file failed: {error}"))?;
    let total_bytes = response.content_length();
    let mut downloaded_bytes = 0_u64;
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| format!("read download chunk failed: {error}"))?;
        file.write_all(&chunk)
            .await
            .map_err(|error| format!("write file chunk failed: {error}"))?;
        downloaded_bytes += chunk.len() as u64;

        if let Some(ref id) = download_id {
            let progress = total_bytes
                .map(|total| {
                    if total == 0 {
                        0.0
                    } else {
                        (downloaded_bytes as f64 / total as f64) * 100.0
                    }
                })
                .unwrap_or(0.0);
            let _ = app.emit_to(
                "main",
                "download://progress",
                DownloadProgressPayload {
                    download_id: id.clone(),
                    downloaded_bytes,
                    total_bytes,
                    progress,
                },
            );
        }
    }

    file.flush()
        .await
        .map_err(|error| format!("flush file failed: {error}"))?;

    Ok(DownloadTrackResult {
        saved_path: target_file.to_string_lossy().to_string(),
        file_name: target_file
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_test_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("drink-music-{name}-{}", now_unix_ms()));
        fs::create_dir_all(&dir).expect("create temp test dir");
        dir
    }

    #[test]
    fn persists_and_loads_audio_cache_index() {
        let root = temp_test_dir("audio-index");
        let entry = AudioCacheIndexEntry {
            key: "track-1".to_string(),
            relative_path: "audio/test.mp3".to_string(),
            size: 128,
            last_accessed_at: 1,
        };

        let audio_dir = root.join(AUDIO_CACHE_NAMESPACE);
        fs::create_dir_all(&audio_dir).expect("create audio dir");
        fs::write(root.join(&entry.relative_path), b"abc").expect("write cached file");

        save_audio_cache_index(&root, &[entry.clone()]).expect("save index");
        let loaded = load_audio_cache_index(&root).expect("load index");

        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].key, entry.key);
        assert_eq!(loaded[0].relative_path, entry.relative_path);
    }

    #[test]
    fn evicts_oldest_entries_when_cache_limit_exceeded() {
        let root = temp_test_dir("audio-evict");
        let audio_dir = root.join(AUDIO_CACHE_NAMESPACE);
        fs::create_dir_all(&audio_dir).expect("create audio dir");

        let first_path = audio_dir.join("first.mp3");
        let second_path = audio_dir.join("second.mp3");
        fs::write(&first_path, vec![0_u8; 80]).expect("write first");
        fs::write(&second_path, vec![0_u8; 80]).expect("write second");

        let mut entries = vec![
            AudioCacheIndexEntry {
                key: "first".to_string(),
                relative_path: format!("{AUDIO_CACHE_NAMESPACE}/first.mp3"),
                size: 80,
                last_accessed_at: 1,
            },
            AudioCacheIndexEntry {
                key: "second".to_string(),
                relative_path: format!("{AUDIO_CACHE_NAMESPACE}/second.mp3"),
                size: 80,
                last_accessed_at: 2,
            },
        ];

        enforce_audio_cache_limit(&root, &mut entries, Some(100)).expect("enforce limit");

        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].key, "second");
        assert!(!first_path.exists());
        assert!(second_path.exists());
    }
}
