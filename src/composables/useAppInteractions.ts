import type { Ref } from "vue";
import type { PlayContextType, Source, Track } from "../types/music";

interface UseAppInteractionsOptions {
  searchKeyword: Ref<string>;
  perSourceLimit: Ref<number>;
  enabledSources: Record<Source, boolean>;
  volume: Ref<number>;
  selectedPlaylistId: Ref<string>;
  playlistNameInput: Ref<string>;
  interleavedResults: Ref<Track[]>;
  createPlaylist: () => void;
  playlistModalVisible: Ref<boolean>;
  persistPreferences: () => void;
  audioRef: Ref<HTMLAudioElement | null>;
  toggleFavoriteCurrent: (track: Track | null) => void;
  currentTrack: Ref<Track | null>;
  toggleFavoriteTrack: (track: Track) => void;
  playFromList: (tab: PlayContextType, index: number, playlistId?: string) => Promise<void>;
  addCurrentToPlaylist: (track: Track | null) => void;
}

export function useAppInteractions(options: UseAppInteractionsOptions) {
  const {
    searchKeyword,
    perSourceLimit,
    enabledSources,
    volume,
    selectedPlaylistId,
    playlistNameInput,
    interleavedResults,
    createPlaylist,
    playlistModalVisible,
    persistPreferences,
    audioRef,
    toggleFavoriteCurrent,
    currentTrack,
    toggleFavoriteTrack,
    playFromList,
    addCurrentToPlaylist,
  } = options;

  function updateSearchKeyword(value: string) {
    searchKeyword.value = value;
  }

  function updatePerSourceLimit(value: number) {
    perSourceLimit.value = value;
  }

  function updateEnabledSource(source: Source, checked: boolean) {
    enabledSources[source] = checked;
  }

  function updateVolume(value: number) {
    volume.value = value;
  }

  function updateSelectedPlaylist(value: string) {
    selectedPlaylistId.value = value;
  }

  function updatePlaylistName(value: string) {
    playlistNameInput.value = value;
  }

  function onCreatePlaylist() {
    createPlaylist();
    playlistModalVisible.value = false;
  }

  function onVolumeInput() {
    if (audioRef.value) audioRef.value.volume = volume.value;
    persistPreferences();
  }

  function onToggleFavoriteCurrent() {
    toggleFavoriteCurrent(currentTrack.value);
  }

  function onTrackFavoriteClick(track: Track) {
    toggleFavoriteTrack(track);
  }

  async function playSearchResult(index: number) {
    const track = interleavedResults.value[index] ?? null;
    if (track && currentTrack.value?.uid === track.uid) return;
    await playFromList("results", index);
  }

  async function playPlaylistTrack(tab: PlayContextType, index: number, playlistId: string, track: Track | null) {
    if (track && currentTrack.value?.uid === track.uid) return;
    await playFromList(tab, index, tab === "playlist" ? playlistId || undefined : undefined);
  }

  function addCurrentTrackToPlaylist() {
    addCurrentToPlaylist(currentTrack.value);
  }

  return {
    updateSearchKeyword,
    updatePerSourceLimit,
    updateEnabledSource,
    updateVolume,
    updateSelectedPlaylist,
    updatePlaylistName,
    onCreatePlaylist,
    onVolumeInput,
    onToggleFavoriteCurrent,
    onTrackFavoriteClick,
    playSearchResult,
    playPlaylistTrack,
    addCurrentTrackToPlaylist,
  };
}
