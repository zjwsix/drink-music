/**
 * 播放模块：负责歌曲详情补全、播放控制、歌词高亮与进度同步。
 * 外层仅提供列表数据与 UI 回调，避免把播放器细节散落在 App 中。
 */
import { computed, nextTick, reactive, ref, type Ref } from "vue";
import { applyKuwoDetails, applyMiguDetails, applyNeteaseDetails, applyQQDetails } from "../services/musicApi";
import type { PlayContextType, PlayMode, Playlist, Track } from "../types/music";
import { buildAudioCandidates, formatTime, parseLRC, tryStartAudio } from "../utils/music";

interface PlayContext {
  type: PlayContextType;
  index: number;
  playlistId: string | null;
}

interface UseMusicPlayerOptions {
  t: (key: string) => string;
  showToast: (message: string) => void;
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

export function useMusicPlayer(options: UseMusicPlayerOptions) {
  const {
    t,
    showToast,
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
  const currentTimeText = ref("00:00");
  const totalTimeText = ref("00:00");
  const progressRatio = ref(0);
  const audioLevel = ref(0);

  let playRequestId = 0;

  const currentTrackTitle = computed(() => currentTrack.value?.title || "No track selected");
  const currentTrackArtist = computed(() => currentTrack.value?.artist || "");
  const currentTrackCover = computed(() => currentTrack.value?.cover || "");
  const currentTrackQuality = computed(() => currentTrack.value?.qualityLabel || "");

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

  async function ensureTrackDetails(track: Track) {
    if (track.detailsLoaded && track.audioUrl && (track.lrc || !track.lrcUrl)) return;

    playerStatus.value = t("playerStatusLoading");

    if (track.source === "migu") {
      const requestNum = track.requestNum || perSourceCurrentLimit.migu || perSourceLimit.value;
      await applyMiguDetails(track, requestNum);
      return;
    }
    if (track.source === "netease") {
      await applyNeteaseDetails(track);
      return;
    }
    if (track.source === "kuwo") {
      await applyKuwoDetails(track);
      return;
    }

    await applyQQDetails(track);
  }

  async function playTrack(track: Track, context?: PlayContext) {
    const reqId = ++playRequestId;
    currentTrack.value = track;

    if (context) {
      playContext.type = context.type;
      playContext.index = context.index;
      playContext.playlistId = context.playlistId;
    }

    playerStatus.value = t("playerStatusLoading");
    lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
    currentLyricIndex.value = -1;

    try {
      await ensureTrackDetails(track);
      if (reqId !== playRequestId) return;

      lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
      currentLyricIndex.value = -1;

      if (!audioRef.value || !track.audioUrl) {
        playerStatus.value = t("playerStatusIdle");
        showToast(t("toastPlayError"));
        return;
      }

      const playable = await tryStartAudio(audioRef.value, buildAudioCandidates(track.audioUrl));
      if (!playable) throw new Error("no playable audio candidate");
      if (reqId !== playRequestId) return;

      track.audioUrl = audioRef.value.currentSrc || track.audioUrl;
      playerStatus.value = t("playerStatusPlaying");
    } catch (error) {
      if (reqId !== playRequestId) return;
      console.error(error);
      playerStatus.value = t("playerStatusIdle");
      showToast(t("toastPlayError"));
    }
  }

  function resolveList(type: PlayContextType, playlistId?: string) {
    if (type === "results") return interleavedResults.value;
    if (type === "favorites") return favorites.value;
    return playlists.value.find((playlist) => playlist.id === (playlistId || selectedPlaylistId.value))?.tracks || [];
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
      await audioRef.value.play().catch(() => undefined);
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
    playerStatus.value = t("playerStatusPlaying");
  }

  function onAudioPause() {
    isPlaying.value = false;
    playerStatus.value = t("playerStatusPaused");
    audioLevel.value = 0;
  }

  async function onAudioEnded() {
    audioLevel.value = 0;
    await playNext("next");
  }

  function toggleLyricsAlt() {
    lyricsAlt.value = !lyricsAlt.value;
  }

  function setIdleStatus() {
    playerStatus.value = t("playerStatusIdle");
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
    currentTimeText,
    totalTimeText,
    progressRatio,
    audioLevel,
    currentTrackTitle,
    currentTrackArtist,
    currentTrackCover,
    currentTrackQuality,
    playTrack,
    playFromList,
    playNext,
    togglePlayPause,
    onProgressClick,
    onAudioTimeUpdate,
    onAudioPlay,
    onAudioPause,
    onAudioEnded,
    toggleLyricsAlt,
    setIdleStatus,
    syncAudioPreferences,
  };
}
