use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{
    image::Image,
    menu::{MenuBuilder, MenuItem, MenuItemBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, Runtime,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState};

#[cfg(windows)]
use souvlaki::{MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig};

const TRAY_ACTION_PLAY_PAUSE: &str = "tray_play_pause";
const TRAY_ACTION_PREV: &str = "tray_prev";
const TRAY_ACTION_NEXT: &str = "tray_next";
const TRAY_ACTION_SHOW: &str = "tray_show";
const TRAY_ACTION_QUIT: &str = "tray_quit";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum PlayerControlAction {
    PlayPause,
    Next,
    Prev,
    Mute,
    ShowWindow,
    Quit,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CloseBehavior {
    MinimizeToTray,
    ExitApp,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutBindings {
    pub play_pause: String,
    pub next: String,
    pub prev: String,
    pub mute: String,
}

impl Default for ShortcutBindings {
    fn default() -> Self {
        Self {
            play_pause: "CTRL+ALT+P".to_string(),
            next: "CTRL+ALT+RIGHT".to_string(),
            prev: "CTRL+ALT+LEFT".to_string(),
            mute: "CTRL+ALT+M".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlSettings {
    pub background_play_enabled: bool,
    pub close_behavior: CloseBehavior,
    pub global_shortcut_enabled: bool,
    pub shortcut_bindings: ShortcutBindings,
}

impl Default for ControlSettings {
    fn default() -> Self {
        Self {
            background_play_enabled: true,
            close_behavior: CloseBehavior::MinimizeToTray,
            global_shortcut_enabled: true,
            shortcut_bindings: ShortcutBindings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSnapshot {
    pub track_uid: Option<String>,
    pub title: String,
    pub artist: String,
    pub cover: String,
    pub is_playing: bool,
    pub current_time: f64,
    pub duration: f64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PlayerControlEventPayload {
    action: PlayerControlAction,
    source: String,
    trigger_ts: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutConflictPayload {
    action: PlayerControlAction,
    combo: String,
    reason: String,
}

pub struct SystemControlState {
    settings: Mutex<ControlSettings>,
    snapshot: Mutex<PlayerSnapshot>,
    tray_play_pause_item: Mutex<Option<MenuItem<tauri::Wry>>>,
    shortcut_map: Mutex<HashMap<PlayerControlAction, String>>,
    #[cfg(windows)]
    media_controls: Mutex<Option<MediaControls>>,
}

impl Default for SystemControlState {
    fn default() -> Self {
        Self {
            settings: Mutex::new(ControlSettings::default()),
            snapshot: Mutex::new(PlayerSnapshot::default()),
            tray_play_pause_item: Mutex::new(None),
            shortcut_map: Mutex::new(HashMap::new()),
            #[cfg(windows)]
            media_controls: Mutex::new(None),
        }
    }
}

impl SystemControlState {
    pub fn current_settings(&self) -> ControlSettings {
        self.settings
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }

    fn set_settings(&self, settings: ControlSettings) {
        if let Ok(mut guard) = self.settings.lock() {
            *guard = settings;
        }
    }

    fn set_snapshot(&self, snapshot: PlayerSnapshot) {
        if let Ok(mut guard) = self.snapshot.lock() {
            *guard = snapshot;
        }
    }

    fn set_tray_play_pause_item(&self, item: MenuItem<tauri::Wry>) {
        if let Ok(mut guard) = self.tray_play_pause_item.lock() {
            *guard = Some(item);
        }
    }

    fn set_tray_play_pause_label(&self, is_playing: bool) {
        if let Ok(guard) = self.tray_play_pause_item.lock() {
            if let Some(item) = guard.as_ref() {
                let _ = item.set_text(if is_playing { "Pause" } else { "Play" });
            }
        }
    }
}

fn now_ts() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or_default()
}

fn emit_player_control_action<R: Runtime>(app: &AppHandle<R>, action: PlayerControlAction, source: &str) {
    let payload = PlayerControlEventPayload {
        action,
        source: source.to_string(),
        trigger_ts: now_ts(),
    };
    let _ = app.emit_to("main", "player-control:action", payload);
}

fn emit_shortcut_conflict<R: Runtime>(app: &AppHandle<R>, action: PlayerControlAction, combo: String, reason: String) {
    let payload = ShortcutConflictPayload {
        action,
        combo,
        reason,
    };
    let _ = app.emit_to("main", "player-control:shortcut-conflict", payload);
}

fn default_shortcut_for_action(action: &PlayerControlAction) -> &'static str {
    match action {
        PlayerControlAction::PlayPause => "CTRL+ALT+P",
        PlayerControlAction::Next => "CTRL+ALT+RIGHT",
        PlayerControlAction::Prev => "CTRL+ALT+LEFT",
        PlayerControlAction::Mute => "CTRL+ALT+M",
        _ => "",
    }
}

fn rebind_shortcuts<R: Runtime>(app: &AppHandle<R>, settings: &ControlSettings) {
    let manager = app.global_shortcut();
    let _ = manager.unregister_all();
    if let Ok(mut map) = app.state::<SystemControlState>().shortcut_map.lock() {
        map.clear();
    }

    if !settings.global_shortcut_enabled {
        return;
    }

    let pairs = vec![
        (PlayerControlAction::PlayPause, settings.shortcut_bindings.play_pause.clone()),
        (PlayerControlAction::Next, settings.shortcut_bindings.next.clone()),
        (PlayerControlAction::Prev, settings.shortcut_bindings.prev.clone()),
        (PlayerControlAction::Mute, settings.shortcut_bindings.mute.clone()),
    ];

    for (action, combo) in pairs {
        let shortcut: Shortcut = match combo.parse() {
            Ok(value) => value,
            Err(error) => {
                emit_shortcut_conflict(app, action.clone(), combo.clone(), error.to_string());
                continue;
            }
        };
        let action_for_handler = action.clone();
        let register_result = manager.on_shortcut(shortcut, move |app_handle, _shortcut, event: ShortcutEvent| {
            if event.state == ShortcutState::Pressed {
                emit_player_control_action(app_handle, action_for_handler.clone(), "shortcut");
            }
        });

        if let Err(error) = register_result {
            emit_shortcut_conflict(app, action.clone(), combo.clone(), error.to_string());

            let fallback_combo = default_shortcut_for_action(&action).to_string();
            if !fallback_combo.is_empty() && fallback_combo != combo {
                if let Ok(fallback_shortcut) = fallback_combo.parse::<Shortcut>() {
                    let action_for_fallback = action.clone();
                    if manager
                        .on_shortcut(fallback_shortcut, move |app_handle, _shortcut, event: ShortcutEvent| {
                            if event.state == ShortcutState::Pressed {
                                emit_player_control_action(app_handle, action_for_fallback.clone(), "shortcut");
                            }
                        })
                        .is_ok()
                    {
                        if let Ok(mut map) = app.state::<SystemControlState>().shortcut_map.lock() {
                            map.insert(action.clone(), fallback_combo.clone());
                        }
                    } else {
                        emit_shortcut_conflict(
                            app,
                            action.clone(),
                            fallback_combo.clone(),
                            "fallback_shortcut_register_failed".to_string(),
                        );
                    }
                }
            }
        } else if let Ok(mut map) = app.state::<SystemControlState>().shortcut_map.lock() {
            map.insert(action.clone(), combo.clone());
        }
    }
}

#[cfg(windows)]
fn init_media_controls(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let hwnd = match window.hwnd() {
        Ok(value) => value.0 as *mut std::ffi::c_void,
        Err(_) => return,
    };

    let config = PlatformConfig {
        display_name: "Drink Music",
        dbus_name: "com.zjwsix.drinkmusic",
        hwnd: Some(hwnd),
    };

    let mut controls = match MediaControls::new(config) {
        Ok(value) => value,
        Err(_) => return,
    };

    let app_handle = app.clone();
    if controls
        .attach(move |event| match event {
            MediaControlEvent::Play | MediaControlEvent::Pause | MediaControlEvent::Toggle => {
                emit_player_control_action(&app_handle, PlayerControlAction::PlayPause, "media_key");
            }
            MediaControlEvent::Next => {
                emit_player_control_action(&app_handle, PlayerControlAction::Next, "media_key");
            }
            MediaControlEvent::Previous => {
                emit_player_control_action(&app_handle, PlayerControlAction::Prev, "media_key");
            }
            _ => {}
        })
        .is_err()
    {
        return;
    }

    if let Ok(mut media_controls) = app.state::<SystemControlState>().media_controls.lock() {
        *media_controls = Some(controls);
    }
}

#[cfg(not(windows))]
fn init_media_controls(_app: &AppHandle) {}

fn sync_media_controls(app: &AppHandle, snapshot: &PlayerSnapshot) {
    #[cfg(windows)]
    {
        if let Ok(mut guard) = app.state::<SystemControlState>().media_controls.lock() {
            if let Some(controls) = guard.as_mut() {
                let metadata = MediaMetadata {
                    title: Some(snapshot.title.as_str()),
                    artist: Some(snapshot.artist.as_str()),
                    cover_url: if snapshot.cover.is_empty() {
                        None
                    } else {
                        Some(snapshot.cover.as_str())
                    },
                    album: None,
                    duration: if snapshot.duration > 0.0 {
                        Some(Duration::from_secs_f64(snapshot.duration.max(0.0)))
                    } else {
                        None
                    },
                };
                let _ = controls.set_metadata(metadata);
                let progress = if snapshot.current_time > 0.0 {
                    Some(MediaPosition(Duration::from_secs_f64(snapshot.current_time.max(0.0))))
                } else {
                    None
                };
                let playback = if snapshot.is_playing {
                    MediaPlayback::Playing { progress }
                } else {
                    MediaPlayback::Paused { progress }
                };
                let _ = controls.set_playback(playback);
            }
        }
    }
}

pub fn setup_system_control(app: &AppHandle) -> tauri::Result<()> {
    let play_pause_item = MenuItemBuilder::with_id(TRAY_ACTION_PLAY_PAUSE, "Play").build(app)?;
    let prev_item = MenuItemBuilder::with_id(TRAY_ACTION_PREV, "Previous").build(app)?;
    let next_item = MenuItemBuilder::with_id(TRAY_ACTION_NEXT, "Next").build(app)?;
    let show_item = MenuItemBuilder::with_id(TRAY_ACTION_SHOW, "Show Window").build(app)?;
    let quit_item = MenuItemBuilder::with_id(TRAY_ACTION_QUIT, "Quit").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&play_pause_item)
        .item(&prev_item)
        .item(&next_item)
        .separator()
        .item(&show_item)
        .item(&quit_item)
        .build()?;

    let mut tray_builder = TrayIconBuilder::new().menu(&menu).on_menu_event(|app, event| {
        match event.id().as_ref() {
            TRAY_ACTION_PLAY_PAUSE => emit_player_control_action(app, PlayerControlAction::PlayPause, "tray"),
            TRAY_ACTION_PREV => emit_player_control_action(app, PlayerControlAction::Prev, "tray"),
            TRAY_ACTION_NEXT => emit_player_control_action(app, PlayerControlAction::Next, "tray"),
            TRAY_ACTION_SHOW => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
                emit_player_control_action(app, PlayerControlAction::ShowWindow, "tray");
            }
            TRAY_ACTION_QUIT => {
                emit_player_control_action(app, PlayerControlAction::Quit, "tray");
                app.exit(0);
            }
            _ => {}
        }
    });

    let tray_icon = Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;
    tray_builder = tray_builder.icon(tray_icon);

    tray_builder.build(app)?;

    app.state::<SystemControlState>()
        .set_tray_play_pause_item(play_pause_item.clone());

    let settings = app.state::<SystemControlState>().current_settings();
    rebind_shortcuts(app, &settings);
    init_media_controls(app);

    Ok(())
}

#[tauri::command]
pub fn sync_control_settings(app: AppHandle, settings: ControlSettings) -> Result<(), String> {
    app.state::<SystemControlState>().set_settings(settings.clone());
    rebind_shortcuts(&app, &settings);
    Ok(())
}

#[tauri::command]
pub fn sync_player_snapshot(app: AppHandle, snapshot: PlayerSnapshot) -> Result<(), String> {
    app.state::<SystemControlState>().set_snapshot(snapshot.clone());
    app.state::<SystemControlState>()
        .set_tray_play_pause_label(snapshot.is_playing);
    sync_media_controls(&app, &snapshot);
    Ok(())
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn quit_app(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}
