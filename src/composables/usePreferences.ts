/**
 * 偏好模块：管理语言、播放模式、音量、静音等用户偏好，并负责本地持久化。
 */
import { ref } from "vue";
import { LS } from "../constants/storage";
import type { Lang, PlayMode } from "../types/music";
import { saveJson } from "../utils/storage";

export function usePreferences() {
  const language = ref<Lang>("zh");
  const playMode = ref<PlayMode>("list");
  const muted = ref(false);
  const volume = ref(0.8);

  function persistPreferences() {
    saveJson(LS.playMode, playMode.value);
    saveJson(LS.volume, volume.value);
    saveJson(LS.muted, muted.value);
    saveJson(LS.lang, language.value);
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
  }

  function setLanguage(lang: Lang) {
    language.value = lang;
    persistPreferences();
  }

  return {
    language,
    playMode,
    muted,
    volume,
    persistPreferences,
    loadPreferences,
    setLanguage,
  };
}
