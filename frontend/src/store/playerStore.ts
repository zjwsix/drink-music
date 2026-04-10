import { audioEngine } from "../services/audioEngine";
import { emitStoreChanged } from "./events";
import { playMetricsStore } from "./playMetricsStore";

export type PlayerStatus = "idle" | "buffering" | "playing" | "paused" | "error";

export type PlayItem = {
  item_id?: string;
  source?: string;
  song_name?: string;
  singers?: string;
  duration?: string;
  download_url?: string;
  raw?: Record<string, unknown>;
};

const BUFFERING_TIMEOUT_DEFAULT_MS = 8000;
const BUFFERING_TIMEOUT_MIN_MS = 5000;
const BUFFERING_TIMEOUT_MAX_MS = 15000;
const RETRY_DELAY_MS = 500;
const BUFFERING_TIMEOUT_KEY = "drink_music_play_buffering_timeout_ms";

function clampTimeout(ms: number): number {
  if (!Number.isFinite(ms)) return BUFFERING_TIMEOUT_DEFAULT_MS;
  return Math.max(BUFFERING_TIMEOUT_MIN_MS, Math.min(BUFFERING_TIMEOUT_MAX_MS, Math.floor(ms)));
}

function parseDurationToSec(text?: string): number {
  if (!text) return NaN;
  const val = text.trim();
  if (!val) return NaN;
  const parts = val.split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return NaN;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return NaN;
}

function pickCoverUrl(item: PlayItem | null): string {
  if (!item) return "";
  const raw = item.raw || {};
  const keys = ["pic", "cover", "cover_url", "img_url", "image", "artwork"];
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export const playerStore = {
  status: "idle" as PlayerStatus,
  currentItem: null as PlayItem | null,
  currentCoverUrl: "",
  errorCode: "",
  errorMessage: "",
  playSessionId: 0,
  retryCount: 0,
  bufferingStartedAt: 0,
  bufferingTimer: null as number | null,
  retryTimer: null as number | null,
  currentTimeSec: 0,
  durationSec: NaN,
  lastProgressUiTs: 0,
  metricsInited: false,
  sessionMarkedSuccess: false,
  sessionMarkedError: false,
  sourceErrorStreak: {} as Record<string, number>,

  pushDebug(message: string, data?: unknown) {
    if (data === undefined) {
      console.log(`[drink-music][player] ${message}`);
    } else {
      console.log(`[drink-music][player] ${message}`, data);
    }
  },

  initMetrics() {
    if (this.metricsInited) return;
    playMetricsStore.load();
    this.metricsInited = true;
  },

  bufferingTimeoutMs() {
    const raw = Number(localStorage.getItem(BUFFERING_TIMEOUT_KEY) || BUFFERING_TIMEOUT_DEFAULT_MS);
    return clampTimeout(raw);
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
      }, this.bufferingTimeoutMs());
    } else if (status === "playing" || status === "idle" || status === "error" || status === "paused") {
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

  sourceOf(item: PlayItem | null): string {
    return String(item?.source || "unknown");
  },

  resetTimeByItem(item: PlayItem | null) {
    this.currentTimeSec = 0;
    this.durationSec = parseDurationToSec(item?.duration);
    this.lastProgressUiTs = 0;
  },

  markSourceSuccess(item: PlayItem | null) {
    const source = this.sourceOf(item);
    this.sourceErrorStreak[source] = 0;
  },

  markSourceError(item: PlayItem | null) {
    const source = this.sourceOf(item);
    this.sourceErrorStreak[source] = (this.sourceErrorStreak[source] || 0) + 1;
  },

  consecutiveSourceErrorTip() {
    const source = this.sourceOf(this.currentItem);
    const n = this.sourceErrorStreak[source] || 0;
    if (n >= 2) {
      return "当前音源连续播放失败，建议切换音源或先下载后播放";
    }
    return "";
  },

  async play(item: PlayItem) {
    this.initMetrics();
    const url = String(item?.download_url || "").trim();
    if (!url) {
      this.status = "error";
      this.errorCode = "PLAY_URL_EMPTY";
      this.errorMessage = "播放链接无效，请重新搜索";
      this.currentItem = item;
      this.currentCoverUrl = pickCoverUrl(item);
      this.resetTimeByItem(item);
      this.notify();
      return;
    }

    this.clearTimers();
    this.playSessionId += 1;
    this.sessionMarkedSuccess = false;
    this.sessionMarkedError = false;
    this.retryCount = 0;
    this.currentItem = item;
    this.currentCoverUrl = pickCoverUrl(item);
    this.resetTimeByItem(item);
    this.errorCode = "";
    this.errorMessage = "";
    this.setStatus("buffering");
    playMetricsStore.addAttempt(this.sourceOf(item));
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
        if (!this.sessionMarkedSuccess) {
          playMetricsStore.addSuccess(this.sourceOf(this.currentItem));
          this.sessionMarkedSuccess = true;
          this.markSourceSuccess(this.currentItem);
        }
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
      onProgress: (sessionId, currentSec, durationSec) => {
        if (sessionId !== this.playSessionId) return;
        this.currentTimeSec = Number.isFinite(currentSec) ? Math.max(0, currentSec) : 0;
        if (Number.isFinite(durationSec) && durationSec > 0) {
          this.durationSec = durationSec;
        }
        const now = Date.now();
        if (now - this.lastProgressUiTs >= 200 || this.status !== "playing") {
          this.lastProgressUiTs = now;
          this.notify();
        }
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

  async retryWithinSession(sessionId: number) {
    if (sessionId !== this.playSessionId) return;
    const url = String(this.currentItem?.download_url || "").trim();
    if (!url) {
      this.handleError(sessionId, "PLAY_URL_EMPTY", "播放链接无效，请重新搜索");
      return;
    }
    this.setStatus("buffering");
    this.notify();
    await audioEngine.play(url);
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
    this.currentCoverUrl = "";
    this.currentTimeSec = 0;
    this.durationSec = NaN;
    this.lastProgressUiTs = 0;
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
      if (this.status === "paused") {
        await this.resume();
        return;
      }
      if (this.status === "error") {
        await this.retry();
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
    if (this.sessionMarkedError) return;

    this.errorCode = code;
    this.errorMessage = message;

    if (!navigator.onLine) {
      this.status = "error";
      this.errorCode = "PLAY_NETWORK_ERROR";
      this.errorMessage = "当前网络离线，请恢复网络后重试";
      playMetricsStore.addError(this.sourceOf(this.currentItem), this.errorCode);
      this.markSourceError(this.currentItem);
      this.sessionMarkedError = true;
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
        void this.retryWithinSession(sid);
      }, RETRY_DELAY_MS);
      return;
    }

    this.status = "error";
    playMetricsStore.addError(this.sourceOf(this.currentItem), code);
    this.markSourceError(this.currentItem);
    this.sessionMarkedError = true;
    this.notify();
  },

  statusForItem(item: PlayItem): PlayerStatus {
    if (!this.isSameItem(this.currentItem, item)) return "idle";
    return this.status;
  },
};
