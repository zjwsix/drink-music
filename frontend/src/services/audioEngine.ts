export type AudioCallbacks = {
  onBuffering: (sessionId: number) => void;
  onPlaying: (sessionId: number) => void;
  onPaused: (sessionId: number) => void;
  onEnded: (sessionId: number) => void;
  onProgress: (sessionId: number, currentSec: number, durationSec: number) => void;
  onError: (sessionId: number, code: string, message: string) => void;
};

class AudioEngine {
  private audio: HTMLAudioElement;
  private callbacks: AudioCallbacks | null;
  private sessionId: number;

  private onLoadStart: (() => void) | null;
  private onWaiting: (() => void) | null;
  private onStalled: (() => void) | null;
  private onCanPlay: (() => void) | null;
  private onLoadedMeta: (() => void) | null;
  private onDurationChange: (() => void) | null;
  private onTimeUpdate: (() => void) | null;
  private onPlayingEv: (() => void) | null;
  private onPauseEv: (() => void) | null;
  private onEndedEv: (() => void) | null;
  private onErrorEv: (() => void) | null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.crossOrigin = "anonymous";
    this.callbacks = null;
    this.sessionId = 0;

    this.onLoadStart = null;
    this.onWaiting = null;
    this.onStalled = null;
    this.onCanPlay = null;
    this.onLoadedMeta = null;
    this.onDurationChange = null;
    this.onTimeUpdate = null;
    this.onPlayingEv = null;
    this.onPauseEv = null;
    this.onEndedEv = null;
    this.onErrorEv = null;
  }

  private detachListeners() {
    if (this.onLoadStart) this.audio.removeEventListener("loadstart", this.onLoadStart);
    if (this.onWaiting) this.audio.removeEventListener("waiting", this.onWaiting);
    if (this.onStalled) this.audio.removeEventListener("stalled", this.onStalled);
    if (this.onCanPlay) this.audio.removeEventListener("canplay", this.onCanPlay);
    if (this.onLoadedMeta) this.audio.removeEventListener("loadedmetadata", this.onLoadedMeta);
    if (this.onDurationChange) this.audio.removeEventListener("durationchange", this.onDurationChange);
    if (this.onTimeUpdate) this.audio.removeEventListener("timeupdate", this.onTimeUpdate);
    if (this.onPlayingEv) this.audio.removeEventListener("playing", this.onPlayingEv);
    if (this.onPauseEv) this.audio.removeEventListener("pause", this.onPauseEv);
    if (this.onEndedEv) this.audio.removeEventListener("ended", this.onEndedEv);
    if (this.onErrorEv) this.audio.removeEventListener("error", this.onErrorEv);

    this.onLoadStart = null;
    this.onWaiting = null;
    this.onStalled = null;
    this.onCanPlay = null;
    this.onLoadedMeta = null;
    this.onDurationChange = null;
    this.onTimeUpdate = null;
    this.onPlayingEv = null;
    this.onPauseEv = null;
    this.onEndedEv = null;
    this.onErrorEv = null;
  }

  bindSession(sessionId: number, callbacks: AudioCallbacks) {
    this.detachListeners();
    this.callbacks = callbacks;
    this.sessionId = sessionId;

    this.onLoadStart = () => this.callbacks?.onBuffering(this.sessionId);
    this.onWaiting = () => this.callbacks?.onBuffering(this.sessionId);
    this.onStalled = () => this.callbacks?.onBuffering(this.sessionId);
    this.onCanPlay = () => this.callbacks?.onProgress(this.sessionId, this.getCurrentTimeSec(), this.getDurationSec());
    this.onLoadedMeta = () => this.callbacks?.onProgress(this.sessionId, this.getCurrentTimeSec(), this.getDurationSec());
    this.onDurationChange = () => this.callbacks?.onProgress(this.sessionId, this.getCurrentTimeSec(), this.getDurationSec());
    this.onTimeUpdate = () => this.callbacks?.onProgress(this.sessionId, this.getCurrentTimeSec(), this.getDurationSec());
    this.onPlayingEv = () => this.callbacks?.onPlaying(this.sessionId);
    this.onPauseEv = () => this.callbacks?.onPaused(this.sessionId);
    this.onEndedEv = () => this.callbacks?.onEnded(this.sessionId);
    this.onErrorEv = () => {
      const err = this.audio.error;
      if (!err) {
        this.callbacks?.onError(this.sessionId, "PLAY_UNKNOWN", "unknown media error");
        return;
      }
      if (err.code === 2) {
        this.callbacks?.onError(this.sessionId, "PLAY_NETWORK_ERROR", "network error");
      } else if (err.code === 3) {
        this.callbacks?.onError(this.sessionId, "PLAY_DECODE_ERROR", "decode error");
      } else if (err.code === 4) {
        this.callbacks?.onError(this.sessionId, "PLAY_NOT_SUPPORTED_BY_SOURCE", "source not supported");
      } else {
        this.callbacks?.onError(this.sessionId, "PLAY_UNKNOWN", "media error");
      }
    };

    this.audio.addEventListener("loadstart", this.onLoadStart);
    this.audio.addEventListener("waiting", this.onWaiting);
    this.audio.addEventListener("stalled", this.onStalled);
    this.audio.addEventListener("canplay", this.onCanPlay);
    this.audio.addEventListener("loadedmetadata", this.onLoadedMeta);
    this.audio.addEventListener("durationchange", this.onDurationChange);
    this.audio.addEventListener("timeupdate", this.onTimeUpdate);
    this.audio.addEventListener("playing", this.onPlayingEv);
    this.audio.addEventListener("pause", this.onPauseEv);
    this.audio.addEventListener("ended", this.onEndedEv);
    this.audio.addEventListener("error", this.onErrorEv);
  }

  async play(url: string): Promise<void> {
    this.audio.src = url;
    this.audio.load();
    try {
      await this.audio.play();
    } catch (e: unknown) {
      this.callbacks?.onError(this.sessionId, "PLAY_START_REJECTED", String(e));
    }
  }

  async resume(): Promise<void> {
    try {
      await this.audio.play();
    } catch (e: unknown) {
      this.callbacks?.onError(this.sessionId, "PLAY_START_REJECTED", String(e));
    }
  }

  pause() {
    this.audio.pause();
  }

  stop() {
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
  }

  getCurrentTimeSec() {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  getDurationSec() {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : NaN;
  }
}

export const audioEngine = new AudioEngine();
