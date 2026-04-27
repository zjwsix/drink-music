/**
 * 播放界面模块：处理下载、标签页切换与播放模式切换等 UI 行为编排。
 */
import type { Ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { PlayContextType, PlayMode, Playlist, Track } from "../types/music";

interface PlayContext {
  type: PlayContextType;
  index: number;
  playlistId: string | null;
}

interface UsePlaybackUiOptions {
  t: (key: string) => string;
  showToast: (message: string) => void;
  activeTab: Ref<PlayContextType>;
  selectedPlaylistId: Ref<string>;
  playlists: Ref<Playlist[]>;
  playContext: PlayContext;
  playMode: Ref<PlayMode>;
  persistPreferences: () => void;
  currentTrack: Ref<Track | null>;
  downloadDir: Ref<string>;
  defaultDownloadDir: Ref<string>;
  ensureTrackReady: (track: Track) => Promise<void>;
  onDownloadRecordCreate?: (track: Track) => string;
  isTrackDownloading?: (track: Track | null) => boolean;
  onDownloadRecordUpdate?: (
    id: string,
    patch: {
      status?: "preparing" | "downloading" | "success" | "failed";
      progress?: number;
      savedPath?: string | null;
      errorMessage?: string | null;
    },
  ) => void;
}

export function usePlaybackUi({
  t,
  showToast,
  activeTab,
  selectedPlaylistId,
  playlists,
  playContext,
  playMode,
  persistPreferences,
  currentTrack,
  downloadDir,
  defaultDownloadDir,
  ensureTrackReady,
  onDownloadRecordCreate,
  isTrackDownloading,
  onDownloadRecordUpdate,
}: UsePlaybackUiOptions) {
  async function handleDownloadTrack(track: Track | null) {
    if (!track) {
      showToast(t("toastDownloadNotReady"));
      return;
    }

    if (isTrackDownloading?.(track)) {
      showToast(t("toastDownloadAlreadyInProgress"));
      return;
    }

    const recordId = onDownloadRecordCreate?.(track);
    try {
      await ensureTrackReady(track);
      if (!track.audioUrl) {
        if (recordId) {
          onDownloadRecordUpdate?.(recordId, {
            status: "failed",
            errorMessage: t("toastDownloadNotReady"),
          });
        }
        showToast(t("toastDownloadNotReady"));
        return;
      }

      if (recordId) onDownloadRecordUpdate?.(recordId, { status: "downloading" });
      showToast(t("toastDownloadStarted"));
      const result = await invoke<{ savedPath: string }>("download_track", {
        downloadId: recordId || null,
        url: track.audioUrl,
        title: track.title,
        artist: track.artist,
        downloadDir: downloadDir.value || defaultDownloadDir.value || null,
      });
      if (recordId) {
        onDownloadRecordUpdate?.(recordId, {
          status: "success",
          progress: 100,
          savedPath: result.savedPath,
          errorMessage: null,
        });
      }
      showToast(`${t("toastDownloadSuccess")}: ${result.savedPath}`);
    } catch (error) {
      console.error(error);
      const message = String((error as Error)?.message || error);
      if (recordId) {
        onDownloadRecordUpdate?.(recordId, {
          status: "failed",
          progress: 0,
          errorMessage: message,
        });
      }
      showToast(`${t("toastDownloadFailed")}: ${String((error as Error)?.message || error)}`);
    }
  }

  async function handleDownloadCurrent() {
    await handleDownloadTrack(currentTrack.value);
  }

  function switchTab(tab: PlayContextType) {
    activeTab.value = tab;
    if (tab === "playlist" && !selectedPlaylistId.value && playlists.value.length) {
      selectedPlaylistId.value = playlists.value[0].id;
    }

    if (tab === "results") {
      playContext.type = "results";
      playContext.playlistId = null;
      return;
    }
    if (tab === "favorites") {
      playContext.type = "favorites";
      playContext.playlistId = null;
      return;
    }

    playContext.type = "playlist";
    playContext.playlistId = selectedPlaylistId.value || null;
  }

  function selectPlayMode(mode: PlayMode) {
    playMode.value = mode;
    persistPreferences();

    if (mode === "list") {
      showToast(t("toastPlaymodeList"));
    } else if (mode === "single") {
      showToast(t("toastPlaymodeSingle"));
    } else {
      showToast(t("toastPlaymodeShuffle"));
    }
  }

  return {
    handleDownloadCurrent,
    handleDownloadTrack,
    switchTab,
    selectPlayMode,
  };
}
