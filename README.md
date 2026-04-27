# drink-music

`drink-music` is a desktop music search and playback app built with `Tauri 2 + Vue 3 + TypeScript`.

The current codebase is the M3 refactor line of the earlier `musicsquare` project. The frontend is now componentized around Vue composables and Tauri desktop bridges, with support for search, playback, audio caching, favorites, playlists, settings, download history, media controls, and session restore.

## Stack

- Frontend: Vue 3, Vite, TypeScript
- Desktop: Tauri 2, Rust
- Testing: Vitest, jsdom

## Current Capabilities

- Search across Migu, Netease, QQ Music, and Kuwo
- Interleaved multi-source result list
- Track playback with progress, lyrics, and mode switching
- Audio cache with configurable capacity and next-track prewarm
- Favorites and custom playlists with local persistence
- Download history and open-folder integration
- Desktop settings for language, storage paths, cache, tray behavior, and shortcuts
- Playback session restore and system control bridge

## Project Structure

```text
drink-music/
+-- src/                # Vue app, components, composables, utils
+-- src-tauri/          # Tauri/Rust desktop backend
+-- doc/                # milestone and design documents
+-- public/             # static assets
`-- dist/               # frontend build output
```

## Development

Install dependencies:

```powershell
corepack enable
pnpm install
```

Run the web frontend only:

```powershell
pnpm dev
```

Run the Tauri desktop app:

```powershell
pnpm tauri dev
```

Build:

```powershell
pnpm build
pnpm tauri build
```

Platform-specific Tauri build:

```powershell
# Windows
pnpm tauri build -- --config src-tauri/tauri.windows.conf.json

# Linux
pnpm tauri build -- --config src-tauri/tauri.linux.conf.json
```

Run tests:

```powershell
npm test
```

## Desktop Notes

- The app uses placeholder icon assets under `src-tauri/icons`.
- To regenerate app icons from `app-icon.png`:

```powershell
pnpm tauri icon .\app-icon.png
```

## Current Engineering Status

- `App.vue` has been decomposed into focused UI components and page-level composables.
- Core stateful logic is covered by Vitest unit tests for search, library, download history, playback cache, preferences, and utility functions.
- Frontend production build, Rust compile checks, and cache-related regression tests are passing.
- Desktop runtime verification has been completed for the current M3 feature set.

## Related Docs

- [M3 README](./doc/m3/README.md)
- [M3 Refactor Tasklist](./doc/m3/refactor_tasklist.md)
- [M3 Refactor Blueprint](./doc/m3/refactor_blueprint.md)
- [Desktop Regression 2026-04-27](./doc/m3/desktop_regression_2026-04-27.md)
- [Audio Cache Regression 2026-04-27](./doc/m3/audio_cache_regression_2026-04-27.md)
- [M3 Completion 2026-04-27](./doc/m3/m3_completion_2026-04-27.md)
- [M3 Release Notes 2026-04-27](./doc/m3/m3_release_notes_2026-04-27.md)

## Acknowledgements

- [CharlesPikachu/musicdl](https://github.com/CharlesPikachu/musicdl)
- [CharlesPikachu/musicsquare](https://github.com/CharlesPikachu/musicsquare)

## License

Released under [PolyForm Noncommercial 1.0.0](./LICENSE).
