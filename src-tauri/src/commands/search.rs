use crate::models::dto::{ApiResponse, Envelope, SearchData, SearchRequest};
use crate::models::error::{AppError, ErrorPayload};
use crate::services::sidecar;

#[tauri::command]
pub fn search_music(req: SearchRequest) -> Result<ApiResponse<SearchData>, ErrorPayload> {
    let envelope = Envelope {
        protocol_version: "v1".into(),
        request_id: uuid::Uuid::new_v4().to_string(),
        payload: req,
    };

    sidecar::run_search(envelope).map_err(|e: AppError| e.payload())
}
