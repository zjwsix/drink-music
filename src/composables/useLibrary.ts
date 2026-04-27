/**
 * 曲库模块：管理收藏、歌单和播放列表标签页，并负责集合数据持久化。
 */
import { computed, ref, type Ref } from "vue";
import { LS } from "../constants/storage";
import type { PlayContextType, Playlist, Track } from "../types/music";
import { normalizeTrack } from "../utils/music";
import { loadJson, saveJson } from "../utils/storage";

interface UseLibraryOptions {
  t: (key: string) => string;
  showToast: (message: string) => void;
  interleavedResults: Ref<Track[]>;
}

export function useLibrary({ t, showToast, interleavedResults }: UseLibraryOptions) {
  const favorites = ref<Track[]>([]);
  const playlists = ref<Playlist[]>([]);
  const activeTab = ref<PlayContextType>("results");
  const selectedPlaylistId = ref("");
  const playlistNameInput = ref("");

  const currentPlaylist = computed(() => playlists.value.find((playlist) => playlist.id === selectedPlaylistId.value) ?? null);
  const activeList = computed(() => {
    if (activeTab.value === "results") return interleavedResults.value;
    if (activeTab.value === "favorites") return favorites.value;
    return currentPlaylist.value?.tracks ?? [];
  });

  const playlistInfoText = computed(() => {
    if (activeTab.value === "results") return t("playlistInfoResults");
    if (activeTab.value === "favorites") return t("playlistInfoFavorites");
    return currentPlaylist.value ? `${t("playlistInfoPlaylist")} - ${currentPlaylist.value.name}` : t("playlistInfoPlaylist");
  });

  function persistCollections() {
    saveJson(LS.favorites, favorites.value);
    saveJson(LS.playlists, playlists.value);
  }

  function loadCollections() {
    favorites.value = loadJson<any[]>(LS.favorites, []).map(normalizeTrack).filter((item) => !!item.uid);
    playlists.value = loadJson<any[]>(LS.playlists, [])
      .map((raw: any) => ({
        id: String(raw.id || ""),
        name: String(raw.name || ""),
        tracks: Array.isArray(raw.tracks) ? raw.tracks.map(normalizeTrack).filter((item: Track) => !!item.uid) : [],
      }))
      .filter((item: Playlist) => !!item.id);

    if (playlists.value.length) selectedPlaylistId.value = playlists.value[0].id;
  }

  function isFavorite(track: Track | null) {
    if (!track) return false;
    return favorites.value.some((item) => item.uid === track.uid);
  }

  function toggleFavoriteTrack(track: Track) {
    const index = favorites.value.findIndex((item) => item.uid === track.uid);
    if (index >= 0) {
      favorites.value.splice(index, 1);
      showToast(t("toastRemovedFavorite"));
    } else {
      favorites.value.push(track);
      showToast(t("toastAddedFavorite"));
    }
    persistCollections();
  }

  function toggleFavoriteCurrent(currentTrack: Track | null) {
    if (!currentTrack) return;
    toggleFavoriteTrack(currentTrack);
  }

  function addCurrentToPlaylist(currentTrack: Track | null) {
    const playlistId = selectedPlaylistId.value;
    if (!playlistId) {
      showToast(t("toastNeedPlaylistSelected"));
      return;
    }

    if (!currentTrack) {
      showToast(t("toastNoCurrentTrack"));
      return;
    }

    const playlist = playlists.value.find((item) => item.id === playlistId);
    if (!playlist) {
      showToast(t("toastNeedPlaylistSelected"));
      return;
    }

    if (playlist.tracks.some((item) => item.uid === currentTrack.uid)) {
      showToast(t("toastAlreadyInList"));
      return;
    }

    playlist.tracks.push(currentTrack);
    persistCollections();
    showToast(t("toastAddedToPlaylist"));
  }

  function createPlaylist() {
    const name = playlistNameInput.value.trim() || "Untitled Playlist";
    const id = `pl-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    playlists.value.push({ id, name, tracks: [] });
    selectedPlaylistId.value = id;
    playlistNameInput.value = "";
    persistCollections();
    showToast(t("toastPlaylistCreated"));
  }

  return {
    favorites,
    playlists,
    activeTab,
    selectedPlaylistId,
    playlistNameInput,
    currentPlaylist,
    activeList,
    playlistInfoText,
    loadCollections,
    isFavorite,
    toggleFavoriteCurrent,
    toggleFavoriteTrack,
    addCurrentToPlaylist,
    createPlaylist,
  };
}
