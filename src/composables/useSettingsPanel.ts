import { computed, ref, type Ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { Lang } from "../types/music";

interface UseSettingsPanelOptions {
  language: Ref<Lang>;
  downloadDir: Ref<string>;
  cacheDir: Ref<string>;
  setLanguage: (lang: Lang) => void;
  setStorageDirectories: (next: { downloadDir?: string; cacheDir?: string }) => void;
  showToast: (message: string) => void;
  t: (key: string) => string;
}

export function useSettingsPanel(options: UseSettingsPanelOptions) {
  const { language, downloadDir, cacheDir, setLanguage, setStorageDirectories, showToast, t } = options;

  const settingsVisible = ref(false);
  const defaultDownloadDir = ref("");
  const defaultCacheDir = ref("");
  const cacheStats = ref({ rootPath: "", fileCount: 0, totalBytes: 0 });
  const settingsDraftLanguage = ref<Lang>("zh");
  const settingsDraftDownloadDir = ref("");
  const settingsDraftCacheDir = ref("");

  const effectiveDownloadDir = computed(() => downloadDir.value || defaultDownloadDir.value);
  const effectiveCacheDir = computed(() => cacheDir.value || defaultCacheDir.value);

  function showDirectoryError(error: unknown) {
    console.error(error);
    showToast(`${t("toastDirectoryInvalid")}: ${String((error as Error)?.message || error)}`);
  }

  function openSettings() {
    settingsDraftLanguage.value = language.value;
    settingsDraftDownloadDir.value = downloadDir.value;
    settingsDraftCacheDir.value = cacheDir.value;
    settingsVisible.value = true;
    void refreshCacheStats();
  }

  function closeSettings() {
    settingsVisible.value = false;
  }

  async function loadStorageDefaults() {
    try {
      const defaults = await invoke<{ downloadDir: string; cacheDir: string }>("get_storage_defaults");
      defaultDownloadDir.value = defaults.downloadDir || "";
      defaultCacheDir.value = defaults.cacheDir || "";
    } catch (error) {
      console.error(error);
    }
  }

  async function normalizeDirectory(path: string) {
    const trimmed = path.trim();
    if (!trimmed) return "";
    const result = await invoke<{ path: string }>("validate_directory", { path: trimmed });
    return result.path;
  }

  async function refreshCacheStats() {
    try {
      cacheStats.value = await invoke<{ rootPath: string; fileCount: number; totalBytes: number }>("get_cache_stats", {
        cacheDir: effectiveCacheDir.value || null,
      });
    } catch (error) {
      console.error(error);
    }
  }

  async function chooseDirectory(target: "download" | "cache") {
    try {
      const currentPath =
        target === "download" ? settingsDraftDownloadDir.value || effectiveDownloadDir.value : settingsDraftCacheDir.value || effectiveCacheDir.value;
      const result = await invoke<{ path: string | null }>("select_directory", { currentPath: currentPath || null });
      if (!result.path) return;
      if (target === "download") settingsDraftDownloadDir.value = result.path;
      else settingsDraftCacheDir.value = result.path;
    } catch (error) {
      showDirectoryError(error);
    }
  }

  function resetSettingsDraft(target: "download" | "cache") {
    if (target === "download") settingsDraftDownloadDir.value = "";
    else settingsDraftCacheDir.value = "";
  }

  async function saveSettings() {
    try {
      const normalizedDownloadDir = await normalizeDirectory(settingsDraftDownloadDir.value);
      const normalizedCacheDir = await normalizeDirectory(settingsDraftCacheDir.value);
      setLanguage(settingsDraftLanguage.value);
      setStorageDirectories({ downloadDir: normalizedDownloadDir, cacheDir: normalizedCacheDir });
      showToast(t("toastSettingsSaved"));
      await refreshCacheStats();
      settingsVisible.value = false;
    } catch (error) {
      showDirectoryError(error);
    }
  }

  async function clearCacheFiles() {
    try {
      cacheStats.value = await invoke<{ rootPath: string; fileCount: number; totalBytes: number }>("clear_cache", {
        cacheDir: effectiveCacheDir.value || null,
      });
      showToast(t("toastCacheCleared"));
    } catch (error) {
      showDirectoryError(error);
    }
  }

  async function openDownloadLocation(path: string) {
    try {
      await invoke("reveal_path", { path });
    } catch (error) {
      console.error(error);
      showToast(`${t("toastOpenFolderFailed")}: ${String((error as Error)?.message || error)}`);
    }
  }

  return {
    settingsVisible,
    defaultDownloadDir,
    defaultCacheDir,
    cacheStats,
    settingsDraftLanguage,
    settingsDraftDownloadDir,
    settingsDraftCacheDir,
    effectiveDownloadDir,
    effectiveCacheDir,
    openSettings,
    closeSettings,
    loadStorageDefaults,
    refreshCacheStats,
    chooseDirectory,
    resetSettingsDraft,
    saveSettings,
    clearCacheFiles,
    openDownloadLocation,
  };
}
