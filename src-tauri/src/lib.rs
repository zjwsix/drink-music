mod settings_io;
mod system_control;

use settings_io::{
    clear_cache, download_track, ensure_audio_cache, get_cache_stats, get_storage_defaults,
    read_cache_text, resolve_cached_audio, reveal_path, select_directory, validate_directory,
    write_cache_text,
};
use system_control::{
    quit_app, show_main_window, sync_control_settings, sync_player_snapshot, CloseBehavior,
    SystemControlState,
};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(SystemControlState::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            sync_control_settings,
            sync_player_snapshot,
            show_main_window,
            quit_app,
            get_storage_defaults,
            select_directory,
            validate_directory,
            download_track,
            read_cache_text,
            write_cache_text,
            resolve_cached_audio,
            ensure_audio_cache,
            get_cache_stats,
            clear_cache,
            reveal_path
        ])
        .setup(|app| {
            system_control::setup_system_control(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let settings = window
                    .app_handle()
                    .state::<SystemControlState>()
                    .current_settings();

                if settings.background_play_enabled
                    && matches!(settings.close_behavior, CloseBehavior::MinimizeToTray)
                {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running drink-music application");
}
