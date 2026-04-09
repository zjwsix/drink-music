use crate::models::dto::{ApiResponse, Envelope, SearchData, SearchRequest};
use crate::models::error::{AppError, ErrorPayload};
use crate::services::sidecar;

#[tauri::command]
pub fn search_music(req: SearchRequest) -> Result<ApiResponse<SearchData>, ErrorPayload> {
    eprintln!(
        "[drink-music][search_music] incoming request keyword='{}' sources={}",
        req.keyword,
        req.sources.len()
    );

    let request_id = uuid::Uuid::new_v4().to_string();
    let envelope = Envelope {
        protocol_version: "v1".into(),
        request_id: request_id.clone(),
        payload: req,
    };

    let result = sidecar::run_search(envelope);
    match &result {
        Ok(resp) => {
            let items = resp.data.as_ref().map(|d| d.items.len()).unwrap_or(0);
            eprintln!(
                "[drink-music][search_music] request_id={} ok=true items={}",
                request_id, items
            );
        }
        Err(err) => eprintln!(
            "[drink-music][search_music] request_id={} ok=false error={:?}",
            request_id, err
        ),
    }

    result.map_err(|e: AppError| e.payload())
}
