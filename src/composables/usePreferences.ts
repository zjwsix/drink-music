/**
 * 偏好模块：管理语言、播放模式、音量、静音与系统控制设置，并负责本地持久化。
 */
import { ref } from "vue";
import { LS } from "../constants/storage";
import type { Lang, PlayMode } from "../types/music";
import {
  DEFAULT_CONTROL_SETTINGS,
  DEFAULT_SHORTCUT_BINDINGS,
  type ControlSettings,
  type ShortcutBindings,
} from "../types/systemControl";
import { loadJson, saveJson } from "../utils/storage";

function sanitizeShortcutBindings(value: unknown): ShortcutBindings {
  const input = (value || {}) as Partial<ShortcutBindings>;
  return {
    playPause: typeof input.playPause === "string" && input.playPause.trim() ? input.playPause : DEFAULT_SHORTCUT_BINDINGS.playPause,
    next: typeof input.next === "string" && input.next.trim() ? input.next : DEFAULT_SHORTCUT_BINDINGS.next,
    prev: typeof input.prev === "string" && input.prev.trim() ? input.prev : DEFAULT_SHORTCUT_BINDINGS.prev,
    mute: typeof input.mute === "string" && input.mute.trim() ? input.mute : DEFAULT_SHORTCUT_BINDINGS.mute,
  };
}

function sanitizeControlSettings(value: unknown): ControlSettings {
  const input = (value || {}) as Partial<ControlSettings>;
  return {
    backgroundPlayEnabled:
      typeof input.backgroundPlayEnabled === "boolean"
        ? input.backgroundPlayEnabled
        : DEFAULT_CONTROL_SETTINGS.backgroundPlayEnabled,
    closeBehavior:
      input.closeBehavior === "exit_app" || input.closeBehavior === "minimize_to_tray"
        ? input.closeBehavior
        : DEFAULT_CONTROL_SETTINGS.closeBehavior,
    globalShortcutEnabled:
      typeof input.globalShortcutEnabled === "boolean"
        ? input.globalShortcutEnabled
        : DEFAULT_CONTROL_SETTINGS.globalShortcutEnabled,
    shortcutBindings: sanitizeShortcutBindings(input.shortcutBindings),
  };
}

export function usePreferences() {
  const language = ref<Lang>("zh");
  const playMode = ref<PlayMode>("list");
  const muted = ref(false);
  const volume = ref(0.8);
  const downloadDir = ref("");
  const cacheDir = ref("");
  const cacheLimitMB = ref(512);
  const controlSettings = ref<ControlSettings>({ ...DEFAULT_CONTROL_SETTINGS });

  function persistPreferences() {
    saveJson(LS.playMode, playMode.value);
    saveJson(LS.volume, volume.value);
    saveJson(LS.muted, muted.value);
    saveJson(LS.lang, language.value);
    saveJson(LS.downloadDir, downloadDir.value);
    saveJson(LS.cacheDir, cacheDir.value);
    saveJson(LS.cacheLimitMB, cacheLimitMB.value);
    saveJson(LS.controlSettings, controlSettings.value);
    saveJson(LS.shortcutBindings, controlSettings.value.shortcutBindings);
  }

  function loadPreferences() {
    const savedLang = localStorage.getItem(LS.lang) as Lang | null;
    if (savedLang === "zh" || savedLang === "en") language.value = savedLang;

    const savedPlayMode = localStorage.getItem(LS.playMode) as PlayMode | null;
    if (savedPlayMode === "list" || savedPlayMode === "single" || savedPlayMode === "shuffle") {
      playMode.value = savedPlayMode;
    }

    const savedVolume = Number(localStorage.getItem(LS.volume));
    if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) volume.value = savedVolume;

    const savedMuted = localStorage.getItem(LS.muted);
    if (savedMuted === "true" || savedMuted === "false") muted.value = savedMuted === "true";

    const savedDownloadDir = loadJson<string>(LS.downloadDir, "");
    downloadDir.value = typeof savedDownloadDir === "string" ? savedDownloadDir : "";

    const savedCacheDir = loadJson<string>(LS.cacheDir, "");
    cacheDir.value = typeof savedCacheDir === "string" ? savedCacheDir : "";

    const savedCacheLimitMB = Number(loadJson<number>(LS.cacheLimitMB, 512));
    if (Number.isFinite(savedCacheLimitMB) && savedCacheLimitMB >= 0) {
      cacheLimitMB.value = savedCacheLimitMB;
    }

    const mergedControlSettings = sanitizeControlSettings(loadJson<unknown>(LS.controlSettings, DEFAULT_CONTROL_SETTINGS));
    const legacyShortcutBindings = sanitizeShortcutBindings(loadJson<unknown>(LS.shortcutBindings, DEFAULT_SHORTCUT_BINDINGS));
    controlSettings.value = {
      ...mergedControlSettings,
      shortcutBindings: sanitizeShortcutBindings({
        ...legacyShortcutBindings,
        ...mergedControlSettings.shortcutBindings,
      }),
    };
  }

  function setLanguage(lang: Lang) {
    language.value = lang;
    persistPreferences();
  }

  function updateControlSettings(patch: Partial<ControlSettings>) {
    controlSettings.value = sanitizeControlSettings({
      ...controlSettings.value,
      ...patch,
      shortcutBindings: patch.shortcutBindings
        ? sanitizeShortcutBindings({ ...controlSettings.value.shortcutBindings, ...patch.shortcutBindings })
        : controlSettings.value.shortcutBindings,
    });
    persistPreferences();
  }

  function setStorageDirectories(next: { downloadDir?: string; cacheDir?: string }) {
    if (typeof next.downloadDir === "string") {
      downloadDir.value = next.downloadDir;
    }
    if (typeof next.cacheDir === "string") {
      cacheDir.value = next.cacheDir;
    }
    persistPreferences();
  }

  function setCacheLimit(limitMB: number) {
    if (!Number.isFinite(limitMB) || limitMB < 0) return;
    cacheLimitMB.value = Math.floor(limitMB);
    persistPreferences();
  }

  return {
    language,
    playMode,
    muted,
    volume,
    downloadDir,
    cacheDir,
    cacheLimitMB,
    controlSettings,
    persistPreferences,
    loadPreferences,
    setLanguage,
    updateControlSettings,
    setStorageDirectories,
    setCacheLimit,
  };
}
