/**
 * 播放会话模块：管理播放上下文本地持久化与恢复。
 */
import { LS } from "../constants/storage";
import type { PlayContextType, PlaybackSession, PlayMode, Source, Track } from "../types/music";
import { loadJson, saveJson } from "../utils/storage";

interface SavePlaybackSessionInput {
  queueType: PlayContextType;
  playlistId: string | null;
  track: Track | null;
  index: number;
  currentTime: number;
  playMode: PlayMode;
  volume: number;
  muted: boolean;
}

const SESSION_VERSION = 1 as const;

export function usePlaybackSession() {
  function savePlaybackSession(input: SavePlaybackSessionInput) {
    const session: PlaybackSession = {
      version: SESSION_VERSION,
      queueType: input.queueType,
      playlistId: input.playlistId,
      trackUid: input.track?.uid || null,
      trackSource: (input.track?.source as Source | undefined) || null,
      index: Number.isFinite(input.index) ? input.index : 0,
      currentTime: Number.isFinite(input.currentTime) ? Math.max(0, input.currentTime) : 0,
      playMode: input.playMode,
      volume: Number.isFinite(input.volume) ? Math.max(0, Math.min(1, input.volume)) : 0.8,
      muted: !!input.muted,
      updatedAt: Date.now(),
    };
    saveJson(LS.playbackSession, session);
  }

  function loadPlaybackSession(): PlaybackSession | null {
    const raw = loadJson<PlaybackSession | null>(LS.playbackSession, null);
    if (!raw || raw.version !== SESSION_VERSION) return null;

    const queueType = raw.queueType;
    if (queueType !== "results" && queueType !== "favorites" && queueType !== "playlist") return null;

    const playMode = raw.playMode;
    if (playMode !== "list" && playMode !== "single" && playMode !== "shuffle") return null;

    return {
      version: SESSION_VERSION,
      queueType,
      playlistId: raw.playlistId || null,
      trackUid: raw.trackUid || null,
      trackSource: raw.trackSource || null,
      index: Number.isFinite(raw.index) ? Math.max(0, raw.index) : 0,
      currentTime: Number.isFinite(raw.currentTime) ? Math.max(0, raw.currentTime) : 0,
      playMode,
      volume: Number.isFinite(raw.volume) ? Math.max(0, Math.min(1, raw.volume)) : 0.8,
      muted: !!raw.muted,
      updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    };
  }

  function clearPlaybackSession() {
    saveJson(LS.playbackSession, null);
  }

  return {
    savePlaybackSession,
    loadPlaybackSession,
    clearPlaybackSession,
  };
}
