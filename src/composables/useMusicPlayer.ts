/**
 * 播放模块：负责歌曲详情补全、播放控制、歌词高亮与进度同步。
 * 外层仅提供列表数据与 UI 回调，避免把播放器细节散落在 App 中。
 */
import { computed, nextTick, reactive, ref, type Ref } from "vue";
import { applyKuwoDetails, applyMiguDetails, applyNeteaseDetails, applyQQDetails } from "../services/musicApi";
import type { PlaybackState, PlayContextType, PlayMode, Playlist, Track } from "../types/music";
import { buildAudioCandidates, formatTime, parseLRC, tryStartAudio } from "../utils/music";
import { buildAudioCacheKey, ensureAudioCache, resolveCachedAudioSource } from "../utils/playbackCache";
import { emitTelemetry } from "../utils/telemetry";

type PlayerErrorType =
  | "detail_fetch_failed"
  | "audio_src_empty"
  | "audio_play_rejected"
  | "audio_candidate_exhausted"
  | "network_or_cors"
  | "unknown";

interface PlayContext {
  type: PlayContextType;
  index: number;
  playlistId: string | null;
}

interface UseMusicPlayerOptions {
  t: (key: string) => string;
  showToast: (message: string) => void;
  cacheDir: Ref<string>;
  cacheLimitMB: Ref<number>;
  perSourceLimit: Ref<number>;
  perSourceCurrentLimit: Record<string, number>;
  playMode: Ref<PlayMode>;
  interleavedResults: Ref<Track[]>;
  favorites: Ref<Track[]>;
  playlists: Ref<Playlist[]>;
  selectedPlaylistId: Ref<string>;
  audioRef: Ref<HTMLAudioElement | null>;
  lyricsContainerRef: Ref<HTMLDivElement | null>;
}

const MAX_RETRIES = 2;
const MAX_MEMORY_CACHE_ENTRIES = 3;

export function useMusicPlayer(options: UseMusicPlayerOptions) {
  const {
    t,
    showToast,
    cacheDir,
    cacheLimitMB,
    perSourceLimit,
    perSourceCurrentLimit,
    playMode,
    interleavedResults,
    favorites,
    playlists,
    selectedPlaylistId,
    audioRef,
    lyricsContainerRef,
  } = options;

  const currentTrack = ref<Track | null>(null);
  const playContext = reactive<PlayContext>({ type: "results", index: -1, playlistId: null });
  const lyricsAlt = ref(false);

  const lyricLines = ref<{ time: number; text: string }[]>([]);
  const currentLyricIndex = ref(-1);
  const isPlaying = ref(false);
  const playerStatus = ref("");
  const playbackState = ref<PlaybackState>("idle");
  const lastError = ref<PlayerErrorType | null>(null);
  const currentTimeText = ref("00:00");
  const totalTimeText = ref("00:00");
  const progressRatio = ref(0);
  const audioLevel = ref(0);

  let playRequestId = 0;
  let consecutiveFatalFailures = 0;
  const memoryAudioCache = new Map<string, string>();
  const audioCacheInFlight = new Map<string, Promise<string | null>>();

  const currentTrackTitle = computed(() => currentTrack.value?.title || "No track selected");
  const currentTrackArtist = computed(() => currentTrack.value?.artist || "");
  const currentTrackCover = computed(() => currentTrack.value?.cover || "");
  const currentTrackQuality = computed(() => currentTrack.value?.qualityLabel || "");

  function setPlaybackState(next: PlaybackState, reason?: string) {
    playbackState.value = next;

    if (next === "playing") playerStatus.value = t("playerStatusPlaying");
    else if (next === "paused") playerStatus.value = t("playerStatusPaused");
    else if (next === "loading" || next === "buffering") playerStatus.value = t("playerStatusLoading");
    else playerStatus.value = t("playerStatusIdle");

    emitTelemetry("player_state_change", {
      state: next,
      reason: reason || null,
      trackUid: currentTrack.value?.uid || null,
      source: currentTrack.value?.source || null,
    });
  }

  function classifyPlaybackError(error: unknown): PlayerErrorType {
    const message = String((error as any)?.message || error || "").toLowerCase();
    if (message.includes("detail") || message.includes("invalid") || message.includes("empty")) return "detail_fetch_failed";
    if (message.includes("no playable") || message.includes("candidate")) return "audio_candidate_exhausted";
    if (message.includes("src") || message.includes("audio_url")) return "audio_src_empty";
    if (message.includes("network") || message.includes("cors") || message.includes("fetch")) return "network_or_cors";
    if (message.includes("play") || message.includes("notallowederror") || message.includes("aborterror")) return "audio_play_rejected";
    return "unknown";
  }

  function rememberMemoryAudioSource(track: Track, sourceUrl: string) {
    const key = buildAudioCacheKey(track);
    if (memoryAudioCache.has(key)) memoryAudioCache.delete(key);
    memoryAudioCache.set(key, sourceUrl);
    while (memoryAudioCache.size > MAX_MEMORY_CACHE_ENTRIES) {
      const oldestKey = memoryAudioCache.keys().next().value;
      if (!oldestKey) break;
      memoryAudioCache.delete(oldestKey);
    }
  }

  function readMemoryAudioSource(track: Track) {
    const key = buildAudioCacheKey(track);
    const sourceUrl = memoryAudioCache.get(key) || null;
    if (!sourceUrl) return null;
    memoryAudioCache.delete(key);
    memoryAudioCache.set(key, sourceUrl);
    return sourceUrl;
  }

  async function updateLyricHighlight(time: number) {
    if (!lyricLines.value.length) return;

    let idx = currentLyricIndex.value;
    if (
      idx < 0 ||
      idx >= lyricLines.value.length ||
      time < lyricLines.value[idx].time ||
      (idx + 1 < lyricLines.value.length && time >= lyricLines.value[idx + 1].time)
    ) {
      idx = lyricLines.value.findIndex((line, i) => {
        const next = lyricLines.value[i + 1];
        return next ? time >= line.time - 0.05 && time < next.time - 0.05 : time >= line.time - 0.05;
      });
    }

    if (idx < 0 || idx === currentLyricIndex.value) return;

    currentLyricIndex.value = idx;
    await nextTick();

    const box = lyricsContainerRef.value;
    const active = box?.querySelector<HTMLElement>(`.lyrics-line[data-index="${idx}"]`);
    if (box && active) {
      box.scrollTo({ top: active.offsetTop - box.clientHeight * 0.45, behavior: "smooth" });
    }
  }

  async function ensureTrackDetails(track: Track, options?: { force?: boolean }) {
    const force = !!options?.force;
    if (!force && track.detailsLoaded && track.audioUrl && (track.lrc || !track.lrcUrl)) return;

    if (track.source === "migu") {
      const requestNum = track.requestNum || perSourceCurrentLimit.migu || perSourceLimit.value;
      await applyMiguDetails(track, requestNum, cacheDir.value);
      return;
    }
    if (track.source === "netease") {
      await applyNeteaseDetails(track, cacheDir.value);
      return;
    }
    if (track.source === "kuwo") {
      await applyKuwoDetails(track, cacheDir.value);
      return;
    }

    await applyQQDetails(track, cacheDir.value);
  }

  function resolveList(type: PlayContextType, playlistId?: string) {
    if (type === "results") return interleavedResults.value;
    if (type === "favorites") return favorites.value;
    return playlists.value.find((playlist) => playlist.id === (playlistId || selectedPlaylistId.value))?.tracks || [];
  }

  function buildPlayableSourceCandidates(preferredSource: string | null, remoteSource: string | null) {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const source of [preferredSource, remoteSource]) {
      for (const candidate of buildAudioCandidates(source)) {
        if (!seen.has(candidate)) {
          seen.add(candidate);
          ordered.push(candidate);
        }
      }
    }
    return ordered;
  }

  async function warmTrackAudioCache(track: Track) {
    if (!track.audioUrl || cacheLimitMB.value <= 0) return null;

    const cacheKey = buildAudioCacheKey(track);
    const inFlight = audioCacheInFlight.get(cacheKey);
    if (inFlight) return inFlight;

    const task = (async () => {
      const result = await ensureAudioCache(cacheDir.value, track, cacheLimitMB.value);
      if (result.sourceUrl) rememberMemoryAudioSource(track, result.sourceUrl);
      return result.sourceUrl;
    })();

    audioCacheInFlight.set(cacheKey, task);
    try {
      return await task;
    } finally {
      audioCacheInFlight.delete(cacheKey);
    }
  }

  async function resolvePreferredAudioSource(track: Track) {
    if (!track.audioUrl || cacheLimitMB.value <= 0) {
      emitTelemetry("cache_disabled_or_missing_audio", {
        trackUid: track.uid,
        source: track.source,
        cacheLimitMB: cacheLimitMB.value,
      });
      return track.audioUrl;
    }

    const memorySource = readMemoryAudioSource(track);
    if (memorySource) {
      emitTelemetry("cache_hit_memory", { trackUid: track.uid, source: track.source });
      return memorySource;
    }

    const diskSource = await resolveCachedAudioSource(cacheDir.value, track);
    if (diskSource) {
      rememberMemoryAudioSource(track, diskSource);
      emitTelemetry("cache_hit_disk", { trackUid: track.uid, source: track.source });
      return diskSource;
    }

    emitTelemetry("cache_miss", { trackUid: track.uid, source: track.source });
    void warmTrackAudioCache(track);
    return track.audioUrl;
  }

  function resolveNextPreloadIndex(listLength: number) {
    if (!listLength || playContext.index < 0) return null;
    if (playMode.value === "single") return playContext.index;
    if (playMode.value === "shuffle") {
      if (listLength === 1) return 0;
      let random = playContext.index;
      while (random === playContext.index) random = Math.floor(Math.random() * listLength);
      return random;
    }
    return (playContext.index + 1) % listLength;
  }

  async function preloadNextTrackAudio() {
    const list = resolveList(playContext.type, playContext.playlistId || undefined);
    const nextIndex = resolveNextPreloadIndex(list.length);
    if (nextIndex === null) return;
    const nextTrack = list[nextIndex];
    if (!nextTrack || nextTrack.uid === currentTrack.value?.uid) return;

    try {
      await ensureTrackDetails(nextTrack);
      await warmTrackAudioCache(nextTrack);
      emitTelemetry("cache_preload_ready", {
        trackUid: nextTrack.uid,
        source: nextTrack.source,
        contextType: playContext.type,
        index: nextIndex,
      });
    } catch (error) {
      console.warn("preload next track audio failed", nextTrack.uid, error);
      emitTelemetry("cache_preload_failed", {
        trackUid: nextTrack.uid,
        source: nextTrack.source,
        message: String((error as Error)?.message || error),
      });
    }
  }

  async function autoSkipAfterFailure() {
    const list = resolveList(playContext.type, playContext.playlistId || undefined);
    if (!list.length) {
      setPlaybackState("idle", "auto_skip_no_list");
      return;
    }

    if (consecutiveFatalFailures >= list.length) {
      setPlaybackState("error", "auto_skip_exhausted");
      showToast(t("toastPlayError"));
      emitTelemetry("player_auto_skip_exhausted", {
        failures: consecutiveFatalFailures,
        listLength: list.length,
      });
      return;
    }

    let nextIndex = playContext.index;
    if (nextIndex < 0 || nextIndex >= list.length) nextIndex = 0;
    nextIndex = (nextIndex + 1) % list.length;

    showToast(t("toastPlayAutoSkipped"));
    emitTelemetry("player_auto_skip", {
      fromIndex: playContext.index,
      toIndex: nextIndex,
      contextType: playContext.type,
      playlistId: playContext.playlistId,
    });

    await playFromList(playContext.type, nextIndex, playContext.playlistId || undefined);
  }

  async function playTrack(track: Track, context?: PlayContext) {
    const reqId = ++playRequestId;
    currentTrack.value = track;
    lastError.value = null;

    if (context) {
      playContext.type = context.type;
      playContext.index = context.index;
      playContext.playlistId = context.playlistId;
    }

    setPlaybackState("loading", "play_request");
    emitTelemetry("player_start_request", {
      uid: track.uid,
      source: track.source,
      contextType: playContext.type,
      playlistId: playContext.playlistId,
      index: playContext.index,
    });

    lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
    currentLyricIndex.value = -1;

    for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt += 1) {
      try {
        if (attempt > 1) {
          showToast(`${t("toastPlayRetrying")} (${attempt - 1}/${MAX_RETRIES})`);
          emitTelemetry("player_retry", {
            uid: track.uid,
            source: track.source,
            attempt: attempt - 1,
          });
        }

        await ensureTrackDetails(track, { force: attempt > 1 });
        if (reqId !== playRequestId) return;

        lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
        currentLyricIndex.value = -1;

        if (!audioRef.value || !track.audioUrl) {
          throw new Error("audio_src_empty");
        }

        const preferredSource = await resolvePreferredAudioSource(track);
        const playable = await tryStartAudio(audioRef.value, buildPlayableSourceCandidates(preferredSource, track.audioUrl));
        if (!playable) throw new Error("no playable audio candidate");
        if (reqId !== playRequestId) return;

        consecutiveFatalFailures = 0;
        setPlaybackState("playing", attempt > 1 ? "recovered" : "play_started");
        if (preferredSource && preferredSource !== track.audioUrl) {
          rememberMemoryAudioSource(track, preferredSource);
        }
        void warmTrackAudioCache(track);
        void preloadNextTrackAudio();

        if (attempt > 1) {
          emitTelemetry("player_recover_success", {
            uid: track.uid,
            source: track.source,
            attemptsUsed: attempt - 1,
          });
        }
        return;
      } catch (error) {
        if (reqId !== playRequestId) return;
        const classified = classifyPlaybackError(error);
        lastError.value = classified;
        console.error(error);

        emitTelemetry("player_error", {
          uid: track.uid,
          source: track.source,
          attempt,
          maxAttempts: MAX_RETRIES + 1,
          errorType: classified,
          message: String((error as any)?.message || error || ""),
        });

        if (attempt <= MAX_RETRIES) continue;
      }
    }

    if (reqId !== playRequestId) return;

    consecutiveFatalFailures += 1;
    setPlaybackState("error", "play_failed_exhausted");
    showToast(t("toastPlayError"));
    await autoSkipAfterFailure();
  }

  async function playFromList(type: PlayContextType, index: number, playlistId?: string) {
    const list = resolveList(type, playlistId);
    if (!list.length) {
      if (type !== "results") showToast(t("toastPlaylistEmpty"));
      return;
    }

    let normalizedIndex = index;
    if (normalizedIndex < 0) normalizedIndex = list.length - 1;
    if (normalizedIndex >= list.length) normalizedIndex = 0;

    const currentPlaylistId = type === "playlist" ? (playlistId || selectedPlaylistId.value || null) : null;
    await playTrack(list[normalizedIndex], { type, index: normalizedIndex, playlistId: currentPlaylistId });
  }

  async function playNext(direction: "prev" | "next") {
    const list = resolveList(playContext.type, playContext.playlistId || undefined);
    if (!list.length) return;

    let nextIndex = playContext.index;
    if (nextIndex < 0 || nextIndex >= list.length) nextIndex = 0;

    if (playMode.value === "single") {
      if (audioRef.value) {
        audioRef.value.currentTime = 0;
        await audioRef.value.play().catch(() => undefined);
      }
      return;
    }

    if (playMode.value === "shuffle" && list.length > 1) {
      let random = nextIndex;
      while (random === nextIndex) random = Math.floor(Math.random() * list.length);
      nextIndex = random;
    } else if (playMode.value === "list") {
      nextIndex = (nextIndex + (direction === "prev" ? -1 : 1) + list.length) % list.length;
    }

    await playFromList(playContext.type, nextIndex, playContext.playlistId || undefined);
  }

  async function togglePlayPause() {
    if (!audioRef.value || !audioRef.value.src) return;
    if (isPlaying.value) {
      audioRef.value.pause();
    } else {
      setPlaybackState("loading", "resume_request");
      await audioRef.value.play().catch(() => {
        setPlaybackState("paused", "resume_failed");
      });
    }
  }

  function onProgressClick(event: MouseEvent) {
    if (!audioRef.value) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    const duration = audioRef.value.duration || 0;
    audioRef.value.currentTime = Math.max(0, Math.min(duration, duration * ratio));
  }

  async function onAudioTimeUpdate() {
    if (!audioRef.value) return;

    const current = audioRef.value.currentTime || 0;
    const duration = audioRef.value.duration || 0;

    currentTimeText.value = formatTime(current);
    totalTimeText.value = formatTime(duration);
    progressRatio.value = duration > 0 ? current / duration : 0;

    const intensity = Math.abs(Math.sin(current * 2.3));
    audioLevel.value = 0.3 + 0.7 * intensity * (audioRef.value.volume || 1);

    await updateLyricHighlight(current);
  }

  function onAudioPlay() {
    isPlaying.value = true;
    setPlaybackState("playing", "audio_play_event");
  }

  function onAudioPause() {
    isPlaying.value = false;
    audioLevel.value = 0;
    if (playbackState.value !== "ended" && playbackState.value !== "error") {
      setPlaybackState("paused", "audio_pause_event");
    }
  }

  function onAudioWaiting() {
    setPlaybackState("buffering", "audio_waiting_event");
  }

  function onAudioCanPlay() {
    if (isPlaying.value && (playbackState.value === "buffering" || playbackState.value === "loading")) {
      setPlaybackState("playing", "audio_canplay_event");
    }
  }

  async function onAudioEnded() {
    audioLevel.value = 0;
    setPlaybackState("ended", "audio_ended_event");
    await playNext("next");
  }

  function toggleLyricsAlt() {
    lyricsAlt.value = !lyricsAlt.value;
  }

  function setIdleStatus() {
    setPlaybackState("idle", "set_idle");
  }

  function syncAudioPreferences(volume: number, muted: boolean) {
    if (!audioRef.value) return;
    audioRef.value.volume = volume;
    audioRef.value.muted = muted;
  }

  return {
    currentTrack,
    playContext,
    lyricsAlt,
    lyricLines,
    currentLyricIndex,
    isPlaying,
    playerStatus,
    playbackState,
    lastError,
    currentTimeText,
    totalTimeText,
    progressRatio,
    audioLevel,
    currentTrackTitle,
    currentTrackArtist,
    currentTrackCover,
    currentTrackQuality,
    ensureTrackDetails,
    playTrack,
    playFromList,
    playNext,
    togglePlayPause,
    onProgressClick,
    onAudioTimeUpdate,
    onAudioPlay,
    onAudioPause,
    onAudioWaiting,
    onAudioCanPlay,
    onAudioEnded,
    toggleLyricsAlt,
    setIdleStatus,
    syncAudioPreferences,
  };
}
