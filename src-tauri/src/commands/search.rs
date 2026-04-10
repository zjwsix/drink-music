use crate::models::dto::{ApiResponse, Envelope, SearchData, SearchRequest};
use crate::models::error::{AppError, ErrorPayload};
use crate::services::sidecar;

#[tauri::command]
pub async fn search_music(req: SearchRequest) -> Result<ApiResponse<SearchData>, ErrorPayload> {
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

    // Run blocking sidecar invocation off the main command executor thread to keep GUI responsive.
    let result = tauri::async_runtime::spawn_blocking(move || sidecar::run_search(envelope))
        .await
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    match &result {
        Ok(resp) => {
            let items_len = resp.data.as_ref().map(|d| d.items.len()).unwrap_or(0);
            eprintln!(
                "[drink-music][search_music] request_id={} ok=true items={}",
                request_id, items_len
            );
            if let Some(data) = &resp.data {
                for (idx, item) in data.items.iter().enumerate() {
                    eprintln!(
                        "[drink-music][search_music][item] request_id={} idx={} source={} song='{}' singers='{}' album='{}' ext={} url={}",
                        request_id,
                        idx + 1,
                        item.source,
                        item.song_name,
                        item.singers,
                        item.album,
                        item.ext,
                        item.download_url
                    );
                }
            }
        }
        Err(err) => eprintln!(
            "[drink-music][search_music] request_id={} ok=false error={:?}",
            request_id, err
        ),
    }

    result.map_err(|e: AppError| e.payload())
}
