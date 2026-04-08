use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use wait_timeout::ChildExt;

use crate::models::dto::{ApiResponse, DownloadEvent, Envelope, SearchData, SearchRequest};
use crate::models::error::AppError;
use crate::services::parser::{parse_json_response, parse_jsonl_event};

enum WorkerExec {
    Exe(PathBuf),
    Python { python: String, script: PathBuf },
}

fn worker_exec() -> WorkerExec {
    let exe = PathBuf::from("src-tauri/bin/musicdl_worker-x86_64-pc-windows-msvc.exe");
    let use_python = std::env::var("DRINK_MUSIC_USE_PYTHON_SIDECAR")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    if !use_python && exe.exists() {
        return WorkerExec::Exe(exe);
    }

    WorkerExec::Python {
        python: "python".to_string(),
        script: PathBuf::from("sidecar/musicdl_worker.py"),
    }
}

fn build_sidecar_command(action: &str, payload: String) -> Result<Command, AppError> {
    let mut cmd = match worker_exec() {
        WorkerExec::Exe(path) => {
            if !path.exists() {
                return Err(AppError::SidecarNotFound);
            }
            Command::new(path)
        }
        WorkerExec::Python { python, script } => {
            if !script.exists() {
                return Err(AppError::SidecarNotFound);
            }
            let mut c = Command::new(python);
            c.arg(script);
            c
        }
    };

    cmd.arg("--action")
        .arg(action)
        .arg("--payload")
        .arg(payload)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    Ok(cmd)
}

pub fn run_search(envelope: Envelope<SearchRequest>) -> Result<ApiResponse<SearchData>, AppError> {
    let payload = serde_json::to_string(&envelope).map_err(|e| AppError::Internal(e.to_string()))?;

    let mut child = build_sidecar_command("search", payload)?
        .spawn()
        .map_err(|e| AppError::SidecarLaunchFailed(e.to_string()))?;

    let timeout = Duration::from_secs(25);
    let status = child
        .wait_timeout(timeout)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    if status.is_none() {
        let _ = child.kill();
        return Err(AppError::Business {
            code: "SEARCH_TIMEOUT".into(),
            message: "search timeout".into(),
        });
    }

    let output = child
        .wait_with_output()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();

    if stdout.is_empty() {
        return Err(AppError::SidecarExitAbnormal);
    }

    let response: ApiResponse<SearchData> = parse_json_response(&stdout)?;
    if !response.ok {
        return Err(AppError::Business {
            code: response.code,
            message: response.message,
        });
    }

    Ok(response)
}

pub fn spawn_download(payload: String) -> Result<Child, AppError> {
    build_sidecar_command("download", payload)?
        .spawn()
        .map_err(|e| AppError::SidecarLaunchFailed(e.to_string()))
}

pub fn read_download_events(child: &mut Child) -> Result<Vec<DownloadEvent>, AppError> {
    let mut events = Vec::new();
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| AppError::ProtocolError("missing stdout".into()))?;

    let reader = BufReader::new(stdout);
    for line in reader.lines() {
        let line = line.map_err(|e| AppError::Internal(e.to_string()))?;
        if line.trim().is_empty() {
            continue;
        }
        let event = parse_jsonl_event(&line)?;
        events.push(event);
    }

    let status = child.wait().map_err(|e| AppError::Internal(e.to_string()))?;
    if !status.success() && events.is_empty() {
        return Err(AppError::SidecarExitAbnormal);
    }

    Ok(events)
}
