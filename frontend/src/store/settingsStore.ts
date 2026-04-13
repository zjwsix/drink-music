import { AppSettings, settingsGet, settingsSave } from "../api/tauriApi";
import { emitStoreChanged } from "./events";

function errMessage(e: any): string {
  return String(e?.message || e || "设置保存失败");
}

export const settingsStore = {
  loaded: false,
  loading: false,
  saving: false,
  error: "",
  cacheDir: "",
  downloadDir: "",
  toast: "",
  toastTimer: null as number | null,

  notify() {
    emitStoreChanged();
  },

  setToast(text: string) {
    this.toast = text;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast = "";
      this.notify();
    }, 1800);
  },

  async init() {
    if (this.loaded || this.loading) return;
    this.loading = true;
    this.error = "";
    this.notify();
    try {
      const cfg = await settingsGet();
      this.cacheDir = cfg.cache_dir || "";
      this.downloadDir = cfg.download_dir || "";
      this.loaded = true;
    } catch (e: any) {
      this.error = errMessage(e);
    } finally {
      this.loading = false;
      this.notify();
    }
  },

  applyDraft(draft: Partial<AppSettings>) {
    if (typeof draft.cache_dir === "string") this.cacheDir = draft.cache_dir;
    if (typeof draft.download_dir === "string") this.downloadDir = draft.download_dir;
    this.notify();
  },

  async save(cacheDir: string, downloadDir: string) {
    this.saving = true;
    this.error = "";
    this.notify();
    try {
      const cfg = await settingsSave(cacheDir, downloadDir);
      this.cacheDir = cfg.cache_dir || "";
      this.downloadDir = cfg.download_dir || "";
      this.setToast("设置已保存");
      this.loaded = true;
    } catch (e: any) {
      this.error = errMessage(e);
      this.setToast(this.error);
    } finally {
      this.saving = false;
      this.notify();
    }
  },
};
