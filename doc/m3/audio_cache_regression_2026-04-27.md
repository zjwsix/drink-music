# Audio Cache Regression Report

Date: 2026-04-27
Project: `drink-music`
Scope: M3.1 playback cache subsystem

## Summary

This round completed the playable audio cache loop for desktop playback:

1. memory cache hit preferred before disk / remote source
2. disk-backed audio cache via Tauri commands
3. configurable cache capacity: `0 / 128 / 512 / 1024 / 2048 MB`
4. LRU-style eviction when cache usage exceeds the configured limit
5. next-track audio prewarm after playback starts

## Code Coverage

Primary implementation:

- [src/composables/useMusicPlayer.ts](D:/zhoujw/my_gits/zjwsix/drink-music/src/composables/useMusicPlayer.ts:1)
- [src/utils/playbackCache.ts](D:/zhoujw/my_gits/zjwsix/drink-music/src/utils/playbackCache.ts:1)
- [src/composables/usePreferences.ts](D:/zhoujw/my_gits/zjwsix/drink-music/src/composables/usePreferences.ts:1)
- [src/components/SettingsModal.vue](D:/zhoujw/my_gits/zjwsix/drink-music/src/components/SettingsModal.vue:1)
- [src-tauri/src/settings_io.rs](D:/zhoujw/my_gits/zjwsix/drink-music/src-tauri/src/settings_io.rs:1)

## Automated Verification

Passed:

1. Frontend unit tests
   Command: `npm test`
   Result: `8` files, `26` tests passed

2. Frontend production build
   Command: `npm run build`
   Result: passed

3. Rust compile check
   Command: `cargo check`
   Result: passed

4. Rust unit tests
   Command: `cargo test`
   Result: `2` cache-related tests passed

## Verified Behaviors

Verified by unit tests or code-level execution path:

1. cache key generation remains stable for the same track identity
2. cache capacity setting persists across reloads
3. Tauri audio cache lookup returns a local playable path on hit
4. Tauri audio cache ensure command stores audio and reports hit/miss state
5. audio cache index survives reload from disk
6. oldest cache entries are evicted first when the configured byte limit is exceeded

Verified by code inspection:

1. playback prefers memory cache, then disk cache, then remote URL
2. after playback starts, the current track is written to cache in background
3. next track is preloaded according to current play mode
4. cache can be disabled by setting capacity to `0`

## Desktop Build Evidence

Updated Windows artifacts were observed after this round:

- `src-tauri/target/release/drink-music.exe`
- `src-tauri/target/release/bundle/nsis/drink-music_0.1.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/drink-music_0.1.0_x64_en-US.msi`

## Manual Desktop Verification

Verified in a real desktop session by manual execution:

1. the app runs normally after the cache subsystem changes
2. cache-enabled playback changes do not block normal desktop playback
3. the new cache-capable build is usable in the desktop runtime

## Environment Limits

Not interactively executed in this CLI environment:

1. measuring actual repeat-play latency improvement from cache hit
2. verifying local cached audio playback in a visible desktop window
3. verifying installed-app behavior after MSI / NSIS installation
4. validating Windows Defender or filesystem policy impact on cached audio files

## Conclusion

The M3.1 cache subsystem is now implemented as a working engineering baseline:

- cache-aware playback path exists
- capacity control exists
- disk persistence exists
- eviction exists
- next-track prewarm exists

What still belongs to deeper acceptance work rather than basic feature validation:

- measuring observable cache-hit latency improvement with explicit timing evidence
- installed-app playback smoke test from packaged `.exe` / `.msi`
