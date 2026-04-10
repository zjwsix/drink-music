use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Envelope<T> {
    pub protocol_version: String,
    pub request_id: String,
    pub payload: T,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub ok: bool,
    pub code: String,
    pub message: String,
    pub protocol_version: String,
    pub request_id: String,
    pub ts: i64,
    pub data: Option<T>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchRequest {
    pub keyword: String,
    pub sources: Vec<String>,
    pub limit_per_source: Option<i32>,
    pub timeout_sec: Option<i32>,
    pub work_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchItem {
    pub item_id: String,
    pub source: String,
    pub song_name: String,
    pub singers: String,
    pub album: String,
    pub duration: String,
    pub file_size: String,
    pub download_url: String,
    pub ext: String,
    pub work_dir: String,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchData {
    pub items: Vec<SearchItem>,
    pub total: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadItem {
    pub source: String,
    pub song_name: String,
    pub singers: String,
    pub download_url: String,
    pub ext: String,
    pub work_dir: String,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadRequest {
    pub task_id: String,
    pub item: DownloadItem,
    pub timeout_connect_sec: Option<i32>,
    pub timeout_read_sec: Option<i32>,
    pub overwrite: Option<bool>,
    pub verify_tls: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadEvent {
    pub event: String,
    pub task_id: Option<String>,
    pub percent: Option<i32>,
    pub downloaded_bytes: Option<i64>,
    pub total_bytes: Option<i64>,
    pub speed_bps: Option<i64>,
    pub eta_sec: Option<i64>,
    pub file_path: Option<String>,
    pub size_bytes: Option<i64>,
    pub code: Option<String>,
    pub message: Option<String>,
    pub ts: i64,
}
