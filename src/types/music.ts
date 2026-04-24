/**
 * 类型模块：定义音乐业务相关的核心类型，供搜索、播放和存储复用。
 */
export type Source = "migu" | "netease" | "qq" | "kuwo";
export type PlayMode = "list" | "single" | "shuffle";
export type PlayContextType = "results" | "favorites" | "playlist";
export type Lang = "zh" | "en";
export type PlaybackState = "idle" | "loading" | "buffering" | "playing" | "paused" | "ended" | "error";

export interface Track {
  uid: string;
  source: Source;
  displayIndex: number;
  keyword: string;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  audioUrl: string | null;
  lrc: string | null;
  lrcUrl: string | null;
  detailsLoaded: boolean;
  quality: string | null;
  qualityLabel: string | null;
  songid?: string;
  qqId?: string;
  songMid?: string;
  qqSearchKey?: string;
  qqQualityText?: string | null;
  requestNum?: number;
  pageUrl?: string | null;
}

export interface Playlist {
  id: string;
  name: string;
  tracks: Track[];
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface PlaybackSession {
  version: 1;
  queueType: PlayContextType;
  playlistId: string | null;
  trackUid: string | null;
  trackSource: Source | null;
  index: number;
  currentTime: number;
  playMode: PlayMode;
  volume: number;
  muted: boolean;
  updatedAt: number;
}

export type DownloadStatus = "preparing" | "downloading" | "success" | "failed";

export interface DownloadRecord {
  id: string;
  trackUid: string;
  title: string;
  artist: string;
  source: Source;
  status: DownloadStatus;
  progress: number;
  savedPath: string | null;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}
