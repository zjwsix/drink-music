/**
 * 播放界面模块：处理下载、标签页切换与播放模式切换等 UI 行为编排。
 */
import type { Ref } from "vue";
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
}: UsePlaybackUiOptions) {
  function handleDownloadCurrent() {
    const track = currentTrack.value;
    if (!track?.audioUrl) {
      showToast(t("toastDownloadNotReady"));
      return;
    }
    window.open(track.audioUrl, "_blank");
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
    switchTab,
    selectPlayMode,
  };
}
