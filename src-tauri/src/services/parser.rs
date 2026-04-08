use crate::models::{dto::DownloadEvent, error::AppError};

pub fn parse_json_response<T: serde::de::DeserializeOwned>(stdout: &str) -> Result<T, AppError> {
    serde_json::from_str(stdout).map_err(|e| AppError::ProtocolError(e.to_string()))
}

pub fn parse_jsonl_event(line: &str) -> Result<DownloadEvent, AppError> {
    serde_json::from_str(line).map_err(|e| AppError::ProtocolError(e.to_string()))
}
