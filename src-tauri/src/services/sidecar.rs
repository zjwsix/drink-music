use std::io::{BufRead, BufReader};
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use encoding_rs::GBK;
use wait_timeout::ChildExt;

use crate::models::dto::{ApiResponse, DownloadEvent, Envelope, SearchData, SearchRequest};
use crate::models::error::AppError;
use crate::services::parser::{parse_json_response, parse_jsonl_event};

#[derive(Clone)]
enum WorkerExec {
    Exe(PathBuf),
    Python { python: String, script: PathBuf },
}

fn project_root_from_manifest() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")))
        .to_path_buf()
}

fn sidecar_exe_path() -> PathBuf {
    // src-tauri/bin/musicdl_worker-x86_64-pc-windows-msvc.exe
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("bin")
        .join("musicdl_worker-x86_64-pc-windows-msvc.exe")
}

fn sidecar_python_script_path() -> PathBuf {
    // <project_root>/sidecar/musicdl_worker.py
    project_root_from_manifest()
        .join("sidecar")
        .join("musicdl_worker.py")
}

fn worker_exec() -> WorkerExec {
    let exe = sidecar_exe_path();
    let script = sidecar_python_script_path();
    let use_python = std::env::var("DRINK_MUSIC_USE_PYTHON_SIDECAR")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    eprintln!(
        "[drink-music][sidecar] resolve paths exe={} script={} use_python={}",
        exe.display(),
        script.display(),
        use_python
    );

    if !use_python && exe.exists() {
        return WorkerExec::Exe(exe);
    }

    WorkerExec::Python {
        python: "python".to_string(),
        script,
    }
}

fn build_sidecar_command(
    worker: WorkerExec,
    action: &str,
    payload: &str,
) -> Result<Command, AppError> {
    let mut cmd = match worker {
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
    #[cfg(target_os = "windows")]
    {
        // Keep sidecar process background-only for GUI app startup.
        cmd.creation_flags(0x08000000);
    }
    Ok(cmd)
}

fn spawn_sidecar(action: &str, payload: String) -> Result<Child, AppError> {
    let primary = worker_exec();
    eprintln!("[drink-music][sidecar] launching action={}", action);

    let primary_spawn = build_sidecar_command(primary.clone(), action, &payload)?
        .spawn()
        .map_err(|e| AppError::SidecarLaunchFailed(e.to_string()));
    if let Ok(child) = primary_spawn {
        eprintln!(
            "[drink-music][sidecar] launched via primary executor action={}",
            action
        );
        return Ok(child);
    }

    // Fallback path: if packaged exe fails to launch, try python worker for dev environments.
    if matches!(primary, WorkerExec::Exe(_)) {
        eprintln!(
            "[drink-music][sidecar] primary launch failed, trying python fallback action={}",
            action
        );
        let fallback = WorkerExec::Python {
            python: "python".to_string(),
            script: sidecar_python_script_path(),
        };
        let fallback_spawn = build_sidecar_command(fallback, action, &payload)?
            .spawn()
            .map_err(|e| AppError::SidecarLaunchFailed(e.to_string()));
        if let Ok(child) = fallback_spawn {
            eprintln!(
                "[drink-music][sidecar] launched via python fallback action={}",
                action
            );
            return Ok(child);
        }
    }

    Err(AppError::SidecarLaunchFailed(
        "failed to launch sidecar via both exe and python fallback".into(),
    ))
}

fn decode_sidecar_output(bytes: &[u8]) -> String {
    if let Ok(s) = String::from_utf8(bytes.to_vec()) {
        return s;
    }
    let (decoded, _, _) = GBK.decode(bytes);
    decoded.into_owned()
}

pub fn run_search(envelope: Envelope<SearchRequest>) -> Result<ApiResponse<SearchData>, AppError> {
    let timeout_sec = envelope
        .payload
        .timeout_sec
        .and_then(|v| {
            if (5..=120).contains(&v) {
                Some(v as u64)
            } else {
                None
            }
        })
        .unwrap_or(20);
    let payload =
        serde_json::to_string(&envelope).map_err(|e| AppError::Internal(e.to_string()))?;

    let mut child = spawn_sidecar("search", payload)?;

    // Give sidecar a small extra buffer for process startup and JSON serialization.
    let timeout = Duration::from_secs(timeout_sec + 10);
    eprintln!(
        "[drink-music][sidecar] search wait timeout={}s (payload timeout={}s)",
        timeout_sec + 10,
        timeout_sec
    );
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
    let stdout = decode_sidecar_output(&output.stdout).trim().to_string();
    let stderr = decode_sidecar_output(&output.stderr).trim().to_string();
    if !stderr.is_empty() {
        eprintln!("[drink-music][sidecar] search stderr={}", stderr);
    }

    if stdout.is_empty() {
        return Err(AppError::SidecarExitAbnormal);
    }
    eprintln!(
        "[drink-music][sidecar] search stdout bytes={}",
        output.stdout.len()
    );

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
    spawn_sidecar("download", payload)
}

pub fn read_download_events(child: &mut Child) -> Result<Vec<DownloadEvent>, AppError> {
    let mut events = Vec::new();
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| AppError::ProtocolError("missing stdout".into()))?;

    let mut reader = BufReader::new(stdout);
    loop {
        let mut buf = Vec::new();
        let n = reader
            .read_until(b'\n', &mut buf)
            .map_err(|e| AppError::Internal(e.to_string()))?;
        if n == 0 {
            break;
        }
        let line = decode_sidecar_output(&buf);
        if line.trim().is_empty() {
            continue;
        }
        let event = parse_jsonl_event(&line)?;
        events.push(event);
    }

    let status = child
        .wait()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    if let Some(mut stderr) = child.stderr.take() {
        use std::io::Read;
        let mut buf = String::new();
        if stderr.read_to_string(&mut buf).is_ok() && !buf.trim().is_empty() {
            eprintln!("[drink-music][sidecar] download stderr={}", buf.trim());
        }
    }
    if !status.success() && events.is_empty() {
        return Err(AppError::SidecarExitAbnormal);
    }

    Ok(events)
}
