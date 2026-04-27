# Desktop Regression Report

Date: 2026-04-27
Project: `drink-music`
Scope: post-`App.vue` decomposition regression verification

## Summary

This round focused on validating that the Vue-side page refactor did not break desktop packaging, Tauri command registration, storage/caching commands, or system control wiring.

## Automated Checks

Passed:

1. Frontend production build
   Command: `npm run build`
   Result: passed

2. Frontend unit tests
   Command: `npm test`
   Result: `8` files, `26` tests passed

3. Rust compile check
   Command: `cargo check`
   Result: passed

4. Windows Tauri package build
   Command: `npm run tauri build -- --config src-tauri/tauri.windows.conf.json`
   Result: passed

Generated artifacts:

- `src-tauri/target/release/drink-music.exe`
- `src-tauri/target/release/bundle/nsis/drink-music_0.1.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/drink-music_0.1.0_x64_en-US.msi`

## Static Behavior Verification

Verified by code inspection:

1. Close-to-tray behavior remains registered in [src-tauri/src/lib.rs](D:/zhoujw/my_gits/zjwsix/drink-music/src-tauri/src/lib.rs:40)
   Behavior:
   When `background_play_enabled` is true and `close_behavior` is `minimize_to_tray`, window close is intercepted and the window is hidden instead of exiting.

2. Tray actions, global shortcuts, and media session wiring remain implemented in [src-tauri/src/system_control.rs](D:/zhoujw/my_gits/zjwsix/drink-music/src-tauri/src/system_control.rs:17)
   Coverage:
   `play_pause`, `next`, `prev`, `mute`, `show_window`, `quit`, shortcut conflict fallback, tray menu labels, and Windows media controls.

3. Storage, cache, download, and folder reveal commands remain exposed in [src-tauri/src/lib.rs](D:/zhoujw/my_gits/zjwsix/drink-music/src-tauri/src/lib.rs:21)
   Coverage:
   `get_storage_defaults`, `select_directory`, `validate_directory`, `download_track`, `read_cache_text`, `write_cache_text`, `get_cache_stats`, `clear_cache`, `reveal_path`.

4. Directory validation, cache stats, cache clear, and download file naming remain implemented in [src-tauri/src/settings_io.rs](D:/zhoujw/my_gits/zjwsix/drink-music/src-tauri/src/settings_io.rs:64)

## Environment Limits

Not interactively executed in this CLI environment:

1. Actual tray icon click behavior
2. Actual global shortcut keypress behavior
3. Window minimize/show visual behavior
4. Native directory picker interaction
5. Installer UI flow for NSIS/MSI

Reason:
The current execution environment is suitable for compile/build/package verification, but not reliable for full manual GUI interaction validation.

## Manual Desktop Verification

Verified in a real desktop session by manual execution:

1. application launches and renders correctly in `pnpm tauri dev`
2. playback remains functional after the `App.vue` decomposition
3. cache-related playback changes run normally in the desktop app

This closes the previously missing runtime validation for the main desktop playback path.

## Conclusion

No regression was found in:

- frontend production build
- frontend unit test baseline
- Rust compile path
- Tauri Windows packaging path
- desktop command registration path

Remaining validation that still belongs to a real desktop session:

- manual tray interaction
- manual global shortcut trigger
- manual settings directory picker interaction
- manual installed-app smoke test from generated `.exe` / `.msi`
