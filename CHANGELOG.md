# Changelog

All notable changes to this project will be documented in this file.

## [0.1.0] - 2026-04-27

### Added

1. multi-source music search across Migu, Netease, QQ Music, and Kuwo
2. desktop playback flow with progress, lyrics, and play-mode switching
3. favorites and custom playlist management with local persistence
4. download flow with status tracking, history, and folder reveal
5. settings for language, download directory, cache directory, cache capacity, tray behavior, and shortcuts
6. playback session restore across app restarts
7. tray, media-session, and global shortcut bridge
8. audio cache subsystem with configurable capacity, disk persistence, eviction, and next-track prewarm
9. M3 completion, regression, and release documentation under `doc/m3`

### Changed

1. refactored the main Vue entry into focused components and page-level composables
2. expanded frontend test coverage for search, library, download history, preferences, and playback cache
3. improved playback behavior so re-clicking the current track does not restart it
4. blocked duplicate download task creation while a track is already downloading

### Verified

1. `npm test`
2. `npm run build`
3. `cargo check`
4. `cargo test`
5. real desktop runtime verification
