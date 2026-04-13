import { audioEngine } from "../services/audioEngine";
import { convertFileSrc } from "@tauri-apps/api/tauri";
import { resolvePlaybackUrl } from "../api/tauriApi";
import { LyricLine, loadLyrics } from "../services/lyricService";
import { probePlaybackUrl } from "../services/probeService";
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
export type LyricStatus = "idle" | "loading" | "ready" | "empty" | "error";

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
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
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

function messageForError(code: string, fallback: string): string {
  if (code === "PLAY_URL_EMPTY") return "\u64ad\u653e\u94fe\u63a5\u65e0\u6548\uff0c\u8bf7\u91cd\u65b0\u641c\u7d22";
  if (code === "PLAY_START_REJECTED") return "\u64ad\u653e\u542f\u52a8\u5931\u8d25\uff0c\u8bf7\u70b9\u51fb\u7ee7\u7eed\u64ad\u653e";
  if (code === "PLAY_NETWORK_TIMEOUT") return "\u7f13\u51b2\u8d85\u65f6\uff0c\u8bf7\u91cd\u8bd5\u6216\u5207\u6362\u97f3\u6e90";
  if (code === "PLAY_NETWORK_ERROR") return "\u64ad\u653e\u7f51\u7edc\u9519\u8bef\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5";
  if (code === "PLAY_DECODE_ERROR") return "\u97f3\u9891\u89e3\u7801\u5931\u8d25\uff0c\u5efa\u8bae\u5207\u6362\u97f3\u6e90";
  if (code === "PLAY_NOT_SUPPORTED_BY_SOURCE") return "\u97f3\u6e90\u8fd4\u56de\u4e0d\u53ef\u64ad\u653e\u683c\u5f0f";
  return fallback || "\u64ad\u653e\u5931\u8d25";
}

function toAudioSrc(pathOrUrl: string, fromCache: boolean): string {
  if (!fromCache) return pathOrUrl;
  const normalized = String(pathOrUrl || "").trim();
  if (!normalized) return normalized;
  return convertFileSrc(normalized);
}

export const playerStore = {
  status: "idle" as PlayerStatus,
  currentItem: null as PlayItem | null,
  currentCoverUrl: "",
  playbackUrl: "",
  errorCode: "",
  errorMessage: "",
  probeCode: "",
  probeMessage: "",
  lastProbeSessionId: 0,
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
  lyricStatus: "idle" as LyricStatus,
  lyricLines: [] as LyricLine[],
  lyricSource: "",
  lyricMessage: "",

  notify() {
    emitStoreChanged();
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
      if (this.bufferingTimer !== null) window.clearTimeout(this.bufferingTimer);
      const sid = this.playSessionId;
      this.bufferingTimer = window.setTimeout(() => {
        if (this.playSessionId !== sid || this.status !== "buffering") return;
        this.handleError(sid, "PLAY_NETWORK_TIMEOUT", "buffering timeout");
      }, this.bufferingTimeoutMs());
      return;
    }
    if (this.bufferingTimer !== null) {
      window.clearTimeout(this.bufferingTimer);
      this.bufferingTimer = null;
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

  clearErrorFlags() {
    this.errorCode = "";
    this.errorMessage = "";
    this.probeCode = "";
    this.probeMessage = "";
  },

  resetLyrics() {
    this.lyricStatus = "idle";
    this.lyricLines = [];
    this.lyricSource = "";
    this.lyricMessage = "";
  },

  async loadLyricsForSession(sessionId: number, item: PlayItem | null) {
    if (!item) {
      this.resetLyrics();
      this.notify();
      return;
    }
    this.lyricStatus = "loading";
    this.lyricLines = [];
    this.lyricSource = "";
    this.lyricMessage = "";
    this.notify();

    try {
      const result = await loadLyrics({ download_url: item.download_url, raw: item.raw });
      if (sessionId !== this.playSessionId || !this.isSameItem(item, this.currentItem)) return;
      this.lyricStatus = result.status;
      this.lyricLines = result.lines;
      this.lyricSource = result.source;
      this.lyricMessage = result.message;
      this.notify();
    } catch (e: unknown) {
      if (sessionId !== this.playSessionId || !this.isSameItem(item, this.currentItem)) return;
      this.lyricStatus = "error";
      this.lyricLines = [];
      this.lyricSource = "error";
      this.lyricMessage = String(e || "load lyrics failed");
      this.notify();
    }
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
      return "\u5f53\u524d\u97f3\u6e90\u8fde\u7eed\u64ad\u653e\u5931\u8d25\uff0c\u5efa\u8bae\u5207\u6362\u97f3\u6e90\u6216\u5148\u4e0b\u8f7d\u540e\u64ad\u653e";
    }
    return "";
  },

  sourceHealthTip() {
    const source = this.sourceOf(this.currentItem);
    const summary = playMetricsStore.sourceSummary(source);
    if (summary.attempts < 30) return "";
    if (summary.timeoutRate > 0.15) {
      return "\u8be5\u97f3\u6e90\u8fd1\u671f\u8d85\u65f6\u7387\u504f\u9ad8\uff0c\u5efa\u8bae\u5207\u6362\u97f3\u6e90\u6216\u5148\u4e0b\u8f7d";
    }
    if (summary.failureRate > 0.2) {
      return "\u8be5\u97f3\u6e90\u8fd1\u671f\u5931\u8d25\u7387\u504f\u9ad8\uff0c\u5efa\u8bae\u5207\u6362\u97f3\u6e90";
    }
    return "";
  },

  async play(item: PlayItem) {
    this.initMetrics();
    const url = String(item?.download_url || "").trim();
    if (!url) {
      this.status = "error";
      this.errorCode = "PLAY_URL_EMPTY";
      this.errorMessage = messageForError(this.errorCode, "");
      this.currentItem = item;
      this.currentCoverUrl = pickCoverUrl(item);
      this.resetTimeByItem(item);
      this.notify();
      return;
    }

    let resolvedUrl = url;
    try {
      const resolved = await resolvePlaybackUrl(item);
      resolvedUrl = toAudioSrc(resolved.play_url || url, resolved.from_cache);
    } catch {
      // Keep network playback path when cache resolver is unavailable.
      resolvedUrl = url;
    }

    this.clearTimers();
    this.playSessionId += 1;
    this.sessionMarkedSuccess = false;
    this.sessionMarkedError = false;
    this.retryCount = 0;
    this.currentItem = item;
    this.playbackUrl = resolvedUrl;
    this.currentCoverUrl = pickCoverUrl(item);
    this.resetTimeByItem(item);
    this.resetLyrics();
    this.clearErrorFlags();
    this.setStatus("buffering");
    playMetricsStore.addAttempt(this.sourceOf(item));
    this.notify();

    const sid = this.playSessionId;
    void this.loadLyricsForSession(sid, item);
    audioEngine.bindSession(sid, {
      onBuffering: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        this.setStatus("buffering");
        this.notify();
      },
      onPlaying: (sessionId) => {
        if (sessionId !== this.playSessionId) return;
        this.clearErrorFlags();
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
        if (Number.isFinite(durationSec) && durationSec > 0) this.durationSec = durationSec;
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

    await audioEngine.play(resolvedUrl);
  },

  async resume() {
    if (!this.currentItem) return;
    this.clearErrorFlags();
    this.setStatus("buffering");
    this.notify();
    await audioEngine.resume();
  },

  async retryWithinSession(sessionId: number) {
    if (sessionId !== this.playSessionId) return;
    const url = String(this.playbackUrl || this.currentItem?.download_url || "").trim();
    if (!url) {
      this.handleError(sessionId, "PLAY_URL_EMPTY", "empty url");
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
    this.playbackUrl = "";
    this.currentCoverUrl = "";
    this.currentTimeSec = 0;
    this.durationSec = NaN;
    this.lastProgressUiTs = 0;
    this.resetLyrics();
    this.clearErrorFlags();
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

  async runProbeForSession(sessionId: number) {
    if (this.lastProbeSessionId === sessionId) return;
    this.lastProbeSessionId = sessionId;
    const url = String(this.currentItem?.download_url || "").trim();
    const result = await probePlaybackUrl(url);
    if (sessionId !== this.playSessionId || this.status !== "error") return;

    this.probeCode = result.code;
    this.probeMessage = result.message;
    if (result.code === "PROBE_HTTP_401" || result.code === "PROBE_HTTP_403") {
      this.errorMessage = "\u97f3\u6e90\u94fe\u63a5\u53ef\u80fd\u5df2\u8fc7\u671f\u6216\u88ab\u62d2\u7edd\uff0c\u5efa\u8bae\u5207\u6362\u97f3\u6e90";
    }
    this.notify();
  },

  handleError(sessionId: number, code: string, message: string) {
    if (sessionId !== this.playSessionId) return;
    if (this.sessionMarkedError) return;

    this.errorCode = code;
    this.errorMessage = messageForError(code, message);

    if (!navigator.onLine) {
      this.status = "error";
      this.errorCode = "PLAY_NETWORK_ERROR";
      this.errorMessage = "\u5f53\u524d\u7f51\u7edc\u79bb\u7ebf\uff0c\u8bf7\u6062\u590d\u7f51\u7edc\u540e\u91cd\u8bd5";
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
    void this.runProbeForSession(sessionId);
  },

  statusForItem(item: PlayItem): PlayerStatus {
    if (!this.isSameItem(this.currentItem, item)) return "idle";
    return this.status;
  },
};
