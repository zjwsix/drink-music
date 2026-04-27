import { computed, type Ref } from "vue";
import type { DownloadStatus, Source, Track } from "../types/music";

interface UseAppPresentationOptions {
  t: (key: string) => string;
  currentTrack: Ref<Track | null>;
  isFavorite: (track: Track | null) => boolean;
}

const sourceTextKey: Record<Source, string> = {
  migu: "sourceMigu",
  netease: "sourceNetease",
  qq: "sourceQQ",
  kuwo: "sourceKuwo",
};

const downloadStatusKeyMap: Record<DownloadStatus, string> = {
  preparing: "downloadStatusPreparing",
  downloading: "downloadStatusDownloading",
  success: "downloadStatusSuccess",
  failed: "downloadStatusFailed",
};

export function useAppPresentation(options: UseAppPresentationOptions) {
  const { t, currentTrack, isFavorite } = options;

  const sourceLabel = (source: Source) => t(sourceTextKey[source]);
  const trackSourceLabel = computed(() => (currentTrack.value ? sourceLabel(currentTrack.value.source) : ""));
  const favActive = computed(() => isFavorite(currentTrack.value));
  const mediaSessionReady = computed(() => ("mediaSession" in navigator) || ("__TAURI_INTERNALS__" in window));

  function downloadStatusLabel(status: DownloadStatus) {
    return t(downloadStatusKeyMap[status]);
  }

  function formatBytes(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
  }

  function formatDateTime(timestamp: number) {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return "-";
    return new Date(timestamp).toLocaleString();
  }

  function formatDownloadProgress(progress: number) {
    if (!Number.isFinite(progress) || progress <= 0) return "0%";
    if (progress >= 100) return "100%";
    return `${Math.max(0, Math.min(99.9, progress)).toFixed(progress >= 10 ? 0 : 1)}%`;
  }

  return {
    sourceLabel,
    trackSourceLabel,
    favActive,
    mediaSessionReady,
    downloadStatusLabel,
    formatBytes,
    formatDateTime,
    formatDownloadProgress,
  };
}
