# M3 Release Notes

Date: 2026-04-27
Project: `drink-music`
Version: `0.1.0`

## Highlights

`drink-music` M3 delivers the desktop-usable milestone of the project.

This release completes the main desktop listening loop:

1. multi-source music search
2. playback with lyrics, progress, and play-mode switching
3. favorites and custom playlists
4. download flow with status tracking and folder reveal
5. settings for language, storage, cache, tray behavior, and shortcuts
6. playback session restore
7. tray, media-session, and global shortcut bridge
8. audio cache with configurable capacity, eviction, and next-track prewarm

## User-Facing Changes

### Playback

1. improved playback resilience with retry and auto-skip behavior
2. playback session can be restored after app restart
3. clicking the currently playing track no longer restarts playback

### Cache

1. audio playback now prefers cache when available
2. cache capacity can be configured in settings
3. next-track audio can be prewarmed after playback starts

### Download

1. download history is visible in settings
2. duplicate download clicks are blocked while a track is already downloading
3. downloaded files can be opened in their containing folder

### Settings and Desktop

1. language switching is available in the app
2. download and cache directories are configurable
3. tray behavior and global shortcuts are configurable
4. media-session and desktop control bridge are integrated

## Engineering Changes

1. `App.vue` was decomposed into focused components and page-level composables
2. stateful frontend logic now has broader unit-test coverage
3. audio cache behavior is covered by frontend and Rust-side tests
4. desktop and cache regression reports were added for M3 closure

## Verification

Completed:

1. `npm test`
2. `npm run build`
3. `cargo check`
4. `cargo test`
5. real desktop runtime verification

Reference:

- [M3 Completion 2026-04-27](D:/zhoujw/my_gits/zjwsix/drink-music/doc/m3/m3_completion_2026-04-27.md:1)
- [Desktop Regression 2026-04-27](D:/zhoujw/my_gits/zjwsix/drink-music/doc/m3/desktop_regression_2026-04-27.md:1)
- [Audio Cache Regression 2026-04-27](D:/zhoujw/my_gits/zjwsix/drink-music/doc/m3/audio_cache_regression_2026-04-27.md:1)

## Packaging

Current Windows artifacts:

- `src-tauri/target/release/drink-music.exe`
- `src-tauri/target/release/bundle/nsis/drink-music_0.1.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/drink-music_0.1.0_x64_en-US.msi`

## Notes

This release marks M3 feature completion.

Remaining work after this point is primarily deeper acceptance work, performance evidence, or future milestone expansion rather than missing M3 core functionality.
