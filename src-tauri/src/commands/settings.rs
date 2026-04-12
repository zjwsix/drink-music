use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::models::error::{AppError, ErrorPayload};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub cache_dir: String,
    pub download_dir: String,
}

fn ensure_dir(path: &Path) -> Result<(), AppError> {
    fs::create_dir_all(path).map_err(|e| AppError::Internal(e.to_string()))
}

fn default_cache_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    let mut dir = app
        .path_resolver()
        .app_data_dir()
        .ok_or_else(|| AppError::Internal("app_data_dir unavailable".into()))?;
    dir.push("drink-music");
    dir.push("cache");
    Ok(dir)
}

fn default_download_dir() -> Result<PathBuf, AppError> {
    if let Some(audio) = dirs::audio_dir() {
        return Ok(audio);
    }
    let mut home =
        dirs::home_dir().ok_or_else(|| AppError::Internal("home_dir unavailable".into()))?;
    home.push("Music");
    Ok(home)
}

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    let mut dir = app
        .path_resolver()
        .app_config_dir()
        .ok_or_else(|| AppError::Internal("app_config_dir unavailable".into()))?;
    dir.push("drink-music");
    ensure_dir(&dir)?;
    dir.push("settings.json");
    Ok(dir)
}

fn normalize_nonempty_dir(input: &str, field: &str) -> Result<PathBuf, AppError> {
    let s = input.trim();
    if s.is_empty() {
        return Err(AppError::Business {
            code: "SETTINGS_INVALID_PARAM".into(),
            message: format!("{field} is required"),
        });
    }
    Ok(PathBuf::from(s))
}

pub fn load_settings(app: &AppHandle) -> Result<AppSettings, AppError> {
    let path = settings_file_path(app)?;
    if path.exists() {
        let raw = fs::read_to_string(&path).map_err(|e| AppError::Internal(e.to_string()))?;
        if !raw.trim().is_empty() {
            if let Ok(parsed) = serde_json::from_str::<AppSettings>(&raw) {
                return Ok(parsed);
            }
        }
    }

    let cache = default_cache_dir(app)?;
    let download = default_download_dir()?;
    ensure_dir(&cache)?;
    ensure_dir(&download)?;
    Ok(AppSettings {
        cache_dir: cache.display().to_string(),
        download_dir: download.display().to_string(),
    })
}

fn save_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), AppError> {
    let path = settings_file_path(app)?;
    let data =
        serde_json::to_string_pretty(settings).map_err(|e| AppError::Internal(e.to_string()))?;
    fs::write(path, data).map_err(|e| AppError::Internal(e.to_string()))
}

#[tauri::command]
pub fn settings_get(app: AppHandle) -> Result<AppSettings, ErrorPayload> {
    let settings = load_settings(&app).map_err(|e| e.payload())?;
    save_settings(&app, &settings).map_err(|e| e.payload())?;
    Ok(settings)
}

#[tauri::command]
pub fn settings_save(
    app: AppHandle,
    cache_dir: String,
    download_dir: String,
) -> Result<AppSettings, ErrorPayload> {
    let cache = normalize_nonempty_dir(&cache_dir, "cache_dir").map_err(|e| e.payload())?;
    let download =
        normalize_nonempty_dir(&download_dir, "download_dir").map_err(|e| e.payload())?;
    ensure_dir(&cache).map_err(|e| e.payload())?;
    ensure_dir(&download).map_err(|e| e.payload())?;
    let settings = AppSettings {
        cache_dir: cache.display().to_string(),
        download_dir: download.display().to_string(),
    };
    save_settings(&app, &settings).map_err(|e| e.payload())?;
    Ok(settings)
}
