mod commands;
mod models;
mod services;
mod state;

use commands::download::{cancel_download, start_download};
use commands::playback_cache::resolve_playback_url;
use commands::playlist::{
    playlist_add_track, playlist_create, playlist_delete, playlist_list, playlist_move_track,
    playlist_remove_track, playlist_rename, playlist_tracks,
};
use commands::runtime::runtime_info;
use commands::search::search_music;
use commands::settings::{settings_get, settings_save};
use state::task_manager::TaskManager;

fn main() {
    tauri::Builder::default()
        .manage(TaskManager::default())
        .invoke_handler(tauri::generate_handler![
            search_music,
            start_download,
            cancel_download,
            resolve_playback_url,
            runtime_info,
            playlist_list,
            playlist_create,
            playlist_rename,
            playlist_delete,
            playlist_tracks,
            playlist_add_track,
            playlist_remove_track,
            playlist_move_track,
            settings_get,
            settings_save
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
