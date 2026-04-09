use serde::Serialize;

#[derive(Serialize)]
pub struct RuntimeInfo {
    pub build_marker: String,
    pub cargo_manifest_dir: String,
    pub current_dir: String,
}

#[tauri::command]
pub fn runtime_info() -> RuntimeInfo {
    let current_dir = std::env::current_dir()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| "<unknown>".to_string());

    RuntimeInfo {
        build_marker: "debug-build-2026-04-09-22:00".to_string(),
        cargo_manifest_dir: env!("CARGO_MANIFEST_DIR").to_string(),
        current_dir,
    }
}
