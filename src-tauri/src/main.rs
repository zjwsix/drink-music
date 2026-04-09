mod commands;
mod models;
mod services;
mod state;

use commands::download::{cancel_download, start_download};
use commands::runtime::runtime_info;
use commands::search::search_music;
use state::task_manager::TaskManager;

fn main() {
    tauri::Builder::default()
        .manage(TaskManager::default())
        .invoke_handler(tauri::generate_handler![
            search_music,
            start_download,
            cancel_download,
            runtime_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
