import { invoke } from "@tauri-apps/api/core";
import type { Ref } from "vue";
import type { PlayContextType, PlayMode, Track } from "../types/music";
import type { PlayerControlAction, PlayerSnapshot } from "../types/systemControl";
import { emitTelemetry } from "../utils/telemetry";

interface PlaybackSessionData {
  queueType: PlayContextType;
  playlistId: string | null;
  trackUid: string | null;
  index: number;
  currentTime: number;
  playMode: PlayMode;
  volume: number;
  muted: boolean;
}

interface UsePlaybackCoordinatorOptions {
  audioRef: Ref<HTMLAudioElement | null>;
  currentTrack: Ref<Track | null>;
  currentTrackTitle: Ref<string>;
  currentTrackArtist: Ref<string>;
  currentTrackCover: Ref<string | null>;
  isPlaying: Ref<boolean>;
  playContext: { type: PlayContextType; index: number; playlistId: string | null };
  playMode: Ref<PlayMode>;
  volume: Ref<number>;
  muted: Ref<boolean>;
  interleavedResults: Ref<Track[]>;
  favorites: Ref<Track[]>;
  playlists: Ref<{ id: string; tracks: Track[] }[]>;
  selectedPlaylistId: Ref<string>;
  persistPreferences: () => void;
  savePlaybackSession: (input: {
    queueType: PlayContextType;
    playlistId: string | null;
    track: Track | null;
    index: number;
    currentTime: number;
    playMode: PlayMode;
    volume: number;
    muted: boolean;
  }) => void;
  loadPlaybackSession: () => PlaybackSessionData | null;
  clearPlaybackSession: () => void;
  syncAudioPreferences: (volume: number, muted: boolean) => void;
  switchTab: (tab: PlayContextType) => void;
  playFromList: (tab: PlayContextType, index: number, playlistId?: string) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  playNext: (direction: "next" | "prev") => Promise<void>;
  onAudioTimeUpdateBase: () => Promise<void>;
  onAudioPlayBase: () => void;
  onAudioPauseBase: () => void;
  onAudioEnded: () => Promise<void>;
  syncPlayerSnapshot: (snapshot: PlayerSnapshot) => Promise<void>;
}

export function usePlaybackCoordinator(options: UsePlaybackCoordinatorOptions) {
  const {
    audioRef,
    currentTrack,
    currentTrackTitle,
    currentTrackArtist,
    currentTrackCover,
    isPlaying,
    playContext,
    playMode,
    volume,
    muted,
    interleavedResults,
    favorites,
    playlists,
    selectedPlaylistId,
    persistPreferences,
    savePlaybackSession,
    loadPlaybackSession,
    clearPlaybackSession,
    syncAudioPreferences,
    switchTab,
    playFromList,
    togglePlayPause,
    playNext,
    onAudioTimeUpdateBase,
    onAudioPlayBase,
    onAudioPauseBase,
    onAudioEnded,
    syncPlayerSnapshot,
  } = options;

  let lastSessionSaveAt = 0;
  const SESSION_SAVE_THROTTLE_MS = 2000;

  function persistPlaybackSession(force = false) {
    const now = Date.now();
    if (!force && now - lastSessionSaveAt < SESSION_SAVE_THROTTLE_MS) return;
    lastSessionSaveAt = now;
    savePlaybackSession({
      queueType: playContext.type,
      playlistId: playContext.playlistId,
      track: currentTrack.value,
      index: playContext.index,
      currentTime: audioRef.value?.currentTime || 0,
      playMode: playMode.value,
      volume: volume.value,
      muted: muted.value,
    });
  }

  function seekAfterRestore(targetTime: number) {
    const audio = audioRef.value;
    if (!audio || !Number.isFinite(targetTime) || targetTime <= 0) return;
    const applySeek = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      audio.currentTime = duration > 0 ? Math.max(0, Math.min(targetTime, duration - 0.1)) : Math.max(0, targetTime);
    };
    if (audio.readyState >= 1) applySeek();
    else audio.addEventListener("loadedmetadata", applySeek, { once: true });
  }

  async function restorePlaybackSession() {
    const session = loadPlaybackSession();
    if (!session || !session.trackUid) return;

    playMode.value = session.playMode;
    volume.value = session.volume;
    muted.value = session.muted;
    persistPreferences();
    syncAudioPreferences(volume.value, muted.value);

    if (session.queueType === "playlist" && session.playlistId) selectedPlaylistId.value = session.playlistId;
    switchTab(session.queueType);

    const list =
      session.queueType === "results"
        ? interleavedResults.value
        : session.queueType === "favorites"
          ? favorites.value
          : playlists.value.find((playlist) => playlist.id === (session.playlistId || selectedPlaylistId.value))?.tracks || [];

    if (!list.length) {
      emitTelemetry("session_restore_fail", { reason: "empty_list", queueType: session.queueType });
      return;
    }

    let index = Math.max(0, Math.min(session.index, list.length - 1));
    const byUidIndex = list.findIndex((item) => item.uid === session.trackUid);
    if (byUidIndex >= 0) index = byUidIndex;

    try {
      await playFromList(session.queueType, index, session.playlistId || undefined);
      seekAfterRestore(session.currentTime);
      emitTelemetry("session_restore_success", { queueType: session.queueType, index, trackUid: session.trackUid });
      persistPlaybackSession(true);
    } catch (error) {
      console.error(error);
      emitTelemetry("session_restore_fail", { reason: "play_failed", queueType: session.queueType, trackUid: session.trackUid });
      clearPlaybackSession();
    }
  }

  async function dispatchPlayerControl(action: PlayerControlAction, source: "tray" | "shortcut" | "media_key" | "frontend") {
    const actionStartTs = Date.now();
    emitTelemetry("control_action_dispatch", { action, source });
    let success = true;
    let reason = "";

    if (action === "play_pause") {
      await togglePlayPause();
    } else if (action === "next") {
      await playNext("next");
    } else if (action === "prev") {
      await playNext("prev");
    } else if (action === "mute") {
      muted.value = !muted.value;
      if (audioRef.value) audioRef.value.muted = muted.value;
      persistPreferences();
    } else if (action === "show_window") {
      try {
        await invoke("show_main_window");
      } catch (error) {
        success = false;
        reason = String((error as Error)?.message || error);
        emitTelemetry("control_action_fail", { action, source, message: reason });
      }
    } else if (action === "quit") {
      try {
        await invoke("quit_app");
      } catch (error) {
        success = false;
        reason = String((error as Error)?.message || error);
        emitTelemetry("control_action_fail", { action, source, message: reason });
      }
    }

    const latencyMs = Date.now() - actionStartTs;
    const eventName = source === "shortcut" ? "shortcut_trigger" : source === "media_key" ? "media_key_trigger" : "tray_action_trigger";
    emitTelemetry(eventName, { action, source, success, reason, latencyMs });
  }

  function buildPlayerSnapshot(): PlayerSnapshot {
    const audio = audioRef.value;
    return {
      trackUid: currentTrack.value?.uid || null,
      title: currentTrackTitle.value,
      artist: currentTrackArtist.value,
      cover: currentTrackCover.value || "",
      isPlaying: isPlaying.value,
      currentTime: audio?.currentTime || 0,
      duration: Number.isFinite(audio?.duration) ? audio?.duration || 0 : 0,
      updatedAt: Date.now(),
    };
  }

  async function onAudioTimeUpdate() {
    await onAudioTimeUpdateBase();
    persistPlaybackSession();
    void syncPlayerSnapshot(buildPlayerSnapshot());
  }

  function onAudioPlay() {
    onAudioPlayBase();
    persistPlaybackSession(true);
    void syncPlayerSnapshot(buildPlayerSnapshot());
  }

  function onAudioPause() {
    onAudioPauseBase();
    persistPlaybackSession(true);
    void syncPlayerSnapshot(buildPlayerSnapshot());
  }

  async function handleAudioEnded() {
    await onAudioEnded();
    persistPlaybackSession(true);
    void syncPlayerSnapshot(buildPlayerSnapshot());
  }

  return {
    persistPlaybackSession,
    restorePlaybackSession,
    dispatchPlayerControl,
    buildPlayerSnapshot,
    onAudioTimeUpdate,
    onAudioPlay,
    onAudioPause,
    handleAudioEnded,
  };
}
