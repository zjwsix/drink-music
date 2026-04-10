import { audioEngine } from "../services/audioEngine";
import { emitStoreChanged } from "./events";

export type PlayerStatus = "idle" | "buffering" | "playing" | "paused" | "error";

export type PlayItem = {
  item_id?: string;
  source?: string;
  song_name?: string;
  singers?: string;
  duration?: string;
  download_url?: string;
};

const BUFFERING_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 500;

export const playerStore = {
  status: "idle" as PlayerStatus,
  currentItem: null as PlayItem | null,
  errorCode: "",
  errorMessage: "",
  playSessionId: 0,
  retryCount: 0,
  bufferingStartedAt: 0,
  bufferingTimer: null as number | null,
  retryTimer: null as number | null,

  pushDebug(message: string, data?: unknown) {
    if (data === undefined) {
      console.log(`[drink-music][player] ${message}`);
    } else {
      console.log(`[drink-music][player] ${message}`, data);
    }
  },

  notify() {
    emitStoreChanged();
  },

  clearTimers() {
    if (this.bufferingTimer !== null) {
      window.clearTimeout(this.bufferingTimer);
      this.bufferingTimer = null;
    }
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  },

  setStatus(status: PlayerStatus) {
    this.status = status;
    if (status === "buffering") {
      this.bufferingStartedAt = Date.now();
      if (this.bufferingTimer !== null) {
        window.clearTimeout(this.bufferingTimer);
      }
      const sid = this.playSessionId;
      this.bufferingTimer = window.setTimeout(() => {
        if (this.playSessionId !== sid || this.status !== "buffering") return;
        this.handleError(sid, "PLAY_NETWORK_TIMEOUT", "buffering timeout");
      }, BUFFERING_TIMEOUT_MS);
    } else if (status === "playing" || status === "idle" || status === "error") {
      if (this.bufferingTimer !== null) {
        window.clearTimeout(this.bufferingTimer);
        this.bufferingTimer = null;
      }
    }
  },

  isSameItem(a: PlayItem | null, b: PlayItem | null) {
    if (!a || !b) return false;
    if (a.item_id && b.item_id) return a.item_id === b.item_id;
    return a.download_url === b.download_url;
  },

  async play(item: PlayItem) {
    const url = String(item?.download_url || "").trim();
    if (!url) {
      this.status = "error";
      this.errorCode = "PLAY_URL_EMPTY";
      this.errorMessage = "播放链接无效，请重新搜索";
      this.notify();
      return;
    }

    this.clearTimers();
    this.playSessionId += 1;
    this.retryCount = 0;
    this.currentItem = item;
    this.errorCode = "";
    this.errorMessage = "";
    this.setStatus("buffering");
    this.notify();

    const sid = this.playSessionId;
    audioEngine.bindSession(sid, {
      onBuffering: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        this.setStatus("buffering");
        this.notify();
      },
      onPlaying: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        this.errorCode = "";
        this.errorMessage = "";
        this.setStatus("playing");
        this.notify();
      },
      onPaused: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        if (this.status === "idle") return;
        this.setStatus("paused");
        this.notify();
      },
      onEnded: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        this.stop();
      },
      onError: (sessionId, code, message) => {
        this.handleError(sessionId, code, message);
      },
    });

    await audioEngine.play(url);
  },

  async resume() {
    if (!this.currentItem) return;
    this.errorCode = "";
    this.errorMessage = "";
    this.setStatus("buffering");
    this.notify();
    await audioEngine.resume();
  },

  pause() {
    if (this.status !== "playing" && this.status !== "buffering") return;
    this.setStatus("paused");
    audioEngine.pause();
    this.notify();
  },

  stop() {
    this.clearTimers();
    audioEngine.stop();
    this.status = "idle";
    this.currentItem = null;
    this.errorCode = "";
    this.errorMessage = "";
    this.notify();
  },

  async retry() {
    if (!this.currentItem) return;
    await this.play(this.currentItem);
  },

  async toggle(item: PlayItem) {
    if (this.isSameItem(this.currentItem, item)) {
      if (this.status === "playing" || this.status === "buffering") {
        this.pause();
        return;
      }
      if (this.status === "paused" || this.status === "error") {
        await this.resume();
        return;
      }
    }
    await this.play(item);
  },

  canAutoRetry(code: string) {
    return code === "PLAY_NETWORK_ERROR" || code === "PLAY_NETWORK_TIMEOUT";
  },

  handleError(sessionId: number, code: string, message: string) {
    if (sessionId !== this.playSessionId) return;
    if (this.status === "error" && this.errorCode) return;

    this.errorCode = code;
    this.errorMessage = message;

    if (!navigator.onLine) {
      this.status = "error";
      this.errorCode = "PLAY_NETWORK_ERROR";
      this.errorMessage = "当前网络离线，请恢复网络后重试";
      this.notify();
      return;
    }

    if (this.retryCount < 1 && this.canAutoRetry(code)) {
      this.retryCount += 1;
      this.setStatus("buffering");
      this.notify();
      const sid = this.playSessionId;
      this.retryTimer = window.setTimeout(() => {
        if (sid !== this.playSessionId) return;
        if (!this.currentItem) return;
        this.play(this.currentItem);
      }, RETRY_DELAY_MS);
      return;
    }

    this.status = "error";
    this.notify();
  },

  statusForItem(item: PlayItem): PlayerStatus {
    if (!this.isSameItem(this.currentItem, item)) return "idle";
    return this.status;
  },
};
