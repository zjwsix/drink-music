use std::thread;

use tauri::{AppHandle, Manager, State};

use crate::models::dto::{DownloadRequest, Envelope};
use crate::models::error::{AppError, ErrorPayload};
use crate::services::sidecar;
use crate::state::task_manager::TaskManager;

#[tauri::command]
pub fn start_download(app: AppHandle, req: DownloadRequest, state: State<TaskManager>) -> Result<(), ErrorPayload> {
    let task_id = req.task_id.clone();
    state.create_task(&task_id);

    let payload = serde_json::to_string(&Envelope {
        protocol_version: "v1".into(),
        request_id: uuid::Uuid::new_v4().to_string(),
        payload: req,
    })
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    let mut child = sidecar::spawn_download(payload).map_err(|e| e.payload())?;
    let app_clone = app.clone();

    thread::spawn(move || {
        match sidecar::read_download_events(&mut child) {
            Ok(events) => {
                for ev in events {
                    if let Some(tid) = ev.task_id.clone() {
                        let manager = app_clone.state::<TaskManager>();
                        match ev.event.as_str() {
                            "download_progress" => manager.update_progress(&tid, ev.percent),
                            "download_done" => manager.finish_task(&tid, ev.file_path.clone()),
                            "download_error" => manager.fail_task(&tid, ev.message.clone()),
                            _ => {}
                        }
                    }
                    let _ = app_clone.emit_all("download_event", &ev);
                }
            }
            Err(err) => {
                let _ = app_clone.emit_all("download_event", err.payload());
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub fn cancel_download(task_id: String, state: State<TaskManager>) -> Result<(), ErrorPayload> {
    state.cancel_task(&task_id);
    Ok(())
}
