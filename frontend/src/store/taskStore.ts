import { cancelDownload, onDownloadEvent, searchMusic, startDownload } from "../api/tauriApi";
import { emitStoreChanged } from "./events";
import { settingsStore } from "./settingsStore";

export type Task = {
  task_id: string;
  status: "Pending" | "Running" | "Success" | "Failed" | "Canceled";
  percent: number | null;
  message?: string;
};

export const taskStore = {
  searchResults: [] as any[],
  tasks: new Map<string, Task>(),
  loading: false,
  error: "",
  debugLogs: [] as string[],

  notify() {
    emitStoreChanged();
  },

  pushDebug(message: string, data?: unknown) {
    const ts = new Date().toISOString();
    const line = data === undefined ? `[${ts}] ${message}` : `[${ts}] ${message} ${JSON.stringify(data)}`;
    this.debugLogs.unshift(line);
    if (this.debugLogs.length > 200) {
      this.debugLogs = this.debugLogs.slice(0, 200);
    }
    console.log(`[drink-music][store] ${message}`, data ?? "");
    window.dispatchEvent(new Event("drink-music-debug-log"));
    this.notify();
  },

  async doSearch(keyword: string, sources: string[]) {
    if (!keyword.trim()) throw new Error("keyword is required");
    if (!sources.length) throw new Error("at least one source is required");
    this.pushDebug("doSearch start", { keyword, sources });
    this.loading = true;
    this.error = "";
    this.notify();
    try {
      const resp: any = await searchMusic({
        keyword,
        sources,
        limit_per_source: 20,
        timeout_sec: 120,
        work_dir: settingsStore.downloadDir || undefined,
      });
      this.searchResults = resp?.data?.items ?? [];
      this.pushDebug("doSearch done", { items: this.searchResults.length });
    } catch (e: any) {
      this.error = String(e);
      this.pushDebug("doSearch error", e);
      throw e;
    } finally {
      this.loading = false;
      this.notify();
    }
  },

  async doDownload(item: any) {
    const taskId = `task_${Date.now()}`;
    this.pushDebug("doDownload start", { taskId, song: item?.song_name });
    this.tasks.set(taskId, { task_id: taskId, status: "Pending", percent: 0, message: "正在提交下载请求..." });
    this.notify();
    try {
      await startDownload({
        task_id: taskId,
        item,
        timeout_connect_sec: 10,
        timeout_read_sec: 30,
        overwrite: false,
        verify_tls: true,
      });
      const t = this.tasks.get(taskId);
      if (t && !t.message) {
        t.message = "下载任务已创建，等待 sidecar 响应...";
      }
      this.notify();
    } catch (e: any) {
      const t = this.tasks.get(taskId);
      if (t) {
        t.status = "Failed";
        t.message = String(e);
      }
      this.pushDebug("doDownload error", e);
      this.notify();
      throw e;
    }
  },

  async doCancel(taskId: string) {
    this.pushDebug("doCancel", { taskId });
    await cancelDownload(taskId);
    const t = this.tasks.get(taskId);
    if (t) t.status = "Canceled";
    this.notify();
  },

  applyEvent(ev: any) {
    this.pushDebug("applyEvent", ev);
    const taskId = ev.task_id;
    if (!taskId) return;
    const task: Task = this.tasks.get(taskId) ?? { task_id: taskId, status: "Pending", percent: 0, message: undefined };

    if (ev.event === "download_started") {
      task.status = "Running";
    } else if (ev.event === "download_progress") {
      task.status = "Running";
      task.percent = ev.percent ?? null;
    } else if (ev.event === "download_done") {
      task.status = "Success";
      task.percent = 100;
      task.message = ev.file_path;
    } else if (ev.event === "download_error") {
      task.status = "Failed";
      task.message = ev.message;
    }

    this.tasks.set(taskId, task);
    this.notify();
  },

  async bindEvents() {
    await onDownloadEvent((ev) => this.applyEvent(ev));
  },
};
