use crate::models::{dto::DownloadEvent, error::AppError};

pub fn parse_json_response<T: serde::de::DeserializeOwned>(stdout: &str) -> Result<T, AppError> {
    let raw = stdout.trim();
    if let Ok(v) = serde_json::from_str::<T>(raw) {
        return Ok(v);
    }

    // Fallback: tolerate sidecar stdout pollution by parsing the last JSON-looking line.
    for line in raw.lines().rev() {
        let t = line.trim();
        if !(t.starts_with('{') || t.starts_with('[')) {
            continue;
        }
        if let Ok(v) = serde_json::from_str::<T>(t) {
            return Ok(v);
        }
    }

    Err(AppError::ProtocolError(
        "stdout does not contain valid JSON response".to_string(),
    ))
}

pub fn parse_jsonl_event(line: &str) -> Result<DownloadEvent, AppError> {
    serde_json::from_str(line).map_err(|e| AppError::ProtocolError(e.to_string()))
}
