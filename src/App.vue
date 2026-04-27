<script setup lang="ts">
import { computed, ref } from "vue";
import AppHeader from "./components/AppHeader.vue";
import PlayerPanel from "./components/PlayerPanel.vue";
import PlaylistModal from "./components/PlaylistModal.vue";
import PlaylistPanel from "./components/PlaylistPanel.vue";
import SearchPanel from "./components/SearchPanel.vue";
import SettingsModal from "./components/SettingsModal.vue";
import ShortcutModal from "./components/ShortcutModal.vue";
import { useControlSettings } from "./composables/useControlSettings";
import { useAppLifecycle } from "./composables/useAppLifecycle";
import { useAppInteractions } from "./composables/useAppInteractions";
import { useAppPresentation } from "./composables/useAppPresentation";
import { useDownloadHistory } from "./composables/useDownloadHistory";
import { useKeyboardShortcuts } from "./composables/useKeyboardShortcuts";
import { useLibrary } from "./composables/useLibrary";
import { useMusicPlayer } from "./composables/useMusicPlayer";
import { useMusicSearch } from "./composables/useMusicSearch";
import { usePlaybackCoordinator } from "./composables/usePlaybackCoordinator";
import { usePlaybackSession } from "./composables/usePlaybackSession";
import { usePlaybackUi } from "./composables/usePlaybackUi";
import { usePreferences } from "./composables/usePreferences";
import { useSettingsPanel } from "./composables/useSettingsPanel";
import { useSystemControlBridge } from "./composables/useSystemControlBridge";
import { useToast } from "./composables/useToast";
import { useVisualEffects } from "./composables/useVisualEffects";
import { TEXT, type TextKey } from "./constants/text";
import type { PlayContextType } from "./types/music";
import type { PlayerSnapshot } from "./types/systemControl";

const shortcutModalVisible = ref(false);
const playlistModalVisible = ref(false);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const audioRef = ref<HTMLAudioElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const miniListRef = ref<HTMLDivElement | null>(null);
const playlistMainRef = ref<HTMLDivElement | null>(null);
const lyricsContainerRef = ref<HTMLDivElement | null>(null);

const setSearchInputRef = (el: HTMLInputElement | null) => {
  searchInputRef.value = el;
};
const setMiniListRef = (el: HTMLDivElement | null) => {
  miniListRef.value = el;
};
const setPlaylistMainRef = (el: HTMLDivElement | null) => {
  playlistMainRef.value = el;
};
const setLyricsContainerRef = (el: HTMLDivElement | null) => {
  lyricsContainerRef.value = el;
};
const setAudioRef = (el: HTMLAudioElement | null) => {
  audioRef.value = el;
};

const { toastVisible, toastText, showToast, clearToastTimer } = useToast();
const { savePlaybackSession, loadPlaybackSession, clearPlaybackSession } = usePlaybackSession();
const {
  records: downloadRecords,
  activeDownloads,
  load: loadDownloadHistory,
  createRecord,
  updateRecord,
  clearCompleted,
  isTrackDownloading,
} = useDownloadHistory();
const {
  language,
  playMode,
  muted,
  volume,
  downloadDir,
  cacheDir,
  cacheLimitMB,
  controlSettings,
  persistPreferences,
  loadPreferences,
  setLanguage,
  setStorageDirectories,
  setCacheLimit,
} = usePreferences();

const t = (key: TextKey) => TEXT[language.value][key] ?? TEXT.zh[key] ?? key;

const { setBackgroundPlayEnabled, setCloseBehavior, setGlobalShortcutEnabled, updateShortcutBindings } = useControlSettings({
  controlSettings,
  persistPreferences,
});

const {
  settingsVisible,
  defaultDownloadDir,
  defaultCacheDir,
  cacheStats,
  settingsDraftLanguage,
  settingsDraftDownloadDir,
  settingsDraftCacheDir,
  settingsDraftCacheLimitMB,
  effectiveDownloadDir,
  effectiveCacheDir,
  openSettings,
  closeSettings,
  loadStorageDefaults,
  refreshCacheStats,
  chooseDirectory,
  resetSettingsDraft,
  saveSettings,
  clearCacheFiles,
  openDownloadLocation,
} = useSettingsPanel({
  language,
  downloadDir,
  cacheDir,
  cacheLimitMB,
  setLanguage,
  setStorageDirectories,
  setCacheLimit,
  showToast,
  t,
});

const {
  perSourceLimit,
  enabledSources,
  perSourceCurrentLimit,
  searchKeyword,
  searchInProgress,
  searchStatus,
  enabledSourceList,
  interleavedResults,
  requestMoreResults: requestMoreResultsInternal,
  submitSearch: submitSearchInternal,
  canAutoLoadMore,
  setIdleStatus,
} = useMusicSearch({ t, showToast });

const {
  favorites,
  playlists,
  activeTab,
  selectedPlaylistId,
  playlistNameInput,
  activeList,
  playlistInfoText,
  loadCollections,
  isFavorite,
  toggleFavoriteCurrent,
  toggleFavoriteTrack,
  addCurrentToPlaylist,
  createPlaylist,
} = useLibrary({
  t,
  showToast,
  interleavedResults,
});

const {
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
  ensureTrackDetails,
  playFromList,
  playNext,
  togglePlayPause,
  onProgressClick,
  onAudioTimeUpdate: onAudioTimeUpdateBase,
  onAudioPlay: onAudioPlayBase,
  onAudioPause: onAudioPauseBase,
  onAudioWaiting,
  onAudioCanPlay,
  onAudioEnded,
  toggleLyricsAlt,
  setIdleStatus: setPlayerIdleStatus,
  syncAudioPreferences,
} = useMusicPlayer({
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
});

const {
  sourceLabel,
  trackSourceLabel,
  favActive,
  mediaSessionReady,
  downloadStatusLabel,
  formatBytes,
  formatDateTime,
  formatDownloadProgress,
} = useAppPresentation({
  t,
  currentTrack,
  isFavorite,
});

const { handleDownloadCurrent, handleDownloadTrack, switchTab, selectPlayMode } = usePlaybackUi({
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
  isTrackDownloading,
  ensureTrackReady: async (track) => {
    await ensureTrackDetails(track, { force: !track.audioUrl });
  },
  onDownloadRecordCreate: createRecord,
  onDownloadRecordUpdate: updateRecord,
});

const { register: registerShortcuts, unregister: unregisterShortcuts } = useKeyboardShortcuts({
  playlistModalVisible,
  shortcutModalVisible,
  audioRef,
  volume,
  muted,
  searchInputRef,
  persistPreferences,
  togglePlayPause,
  playNext,
  toggleFavoriteCurrent: () => toggleFavoriteCurrent(currentTrack.value),
  toggleLyricsAlt,
});
const { setupParticles, setupRipple } = useVisualEffects({ canvasRef, audioLevel });
const syncPlayerSnapshotRef = ref<(snapshot: PlayerSnapshot) => Promise<void>>(async () => {});

const {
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
} = useAppInteractions({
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
});

function clearCompletedDownloads() {
  clearCompleted();
}

async function requestMoreResults() {
  await requestMoreResultsInternal();
}

async function submitSearch() {
  await submitSearchInternal();
  if (!currentTrack.value && interleavedResults.value.length) {
    await playFromList("results", 0);
    persistPlaybackSession(true);
  }
}

async function onMiniScroll() {
  const element = miniListRef.value;
  if (!element || !canAutoLoadMore() || !enabledSourceList.value.length) return;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 10) await requestMoreResults();
}

async function onPlaylistMainScroll() {
  const element = playlistMainRef.value;
  if (!element || activeTab.value !== "results" || !canAutoLoadMore() || !enabledSourceList.value.length) return;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 10) await requestMoreResults();
}

const { persistPlaybackSession, restorePlaybackSession, dispatchPlayerControl, buildPlayerSnapshot, onAudioTimeUpdate, onAudioPlay, onAudioPause, handleAudioEnded } =
  usePlaybackCoordinator({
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
    syncPlayerSnapshot: (snapshot) => syncPlayerSnapshotRef.value(snapshot),
  });

const { registerBridge, syncControlSettings, syncPlayerSnapshot } = useSystemControlBridge({
  dispatchPlayerControl,
  onShortcutConflict: (payload) => {
    showToast(`${t("toastShortcutConflict")}: ${payload.combo}`);
  },
});

syncPlayerSnapshotRef.value = syncPlayerSnapshot;

useAppLifecycle({
  language,
  activeTab,
  selectedPlaylistId,
  controlSettings,
  volume,
  muted,
  playMode,
  currentTrackUid: computed(() => currentTrack.value?.uid),
  playContext,
  t,
  loadPreferences,
  loadCollections,
  loadDownloadHistory,
  loadStorageDefaults,
  setIdleStatus,
  setPlayerIdleStatus,
  syncAudioPreferences,
  registerShortcuts,
  unregisterShortcuts,
  registerBridge,
  setupParticles,
  setupRipple,
  syncControlSettings,
  syncPlayerSnapshot,
  buildPlayerSnapshot,
  updateRecord,
  restorePlaybackSession,
  persistPlaybackSession,
  clearToastTimer,
});
</script>

<template>
  <canvas ref="canvasRef" id="bg-canvas"></canvas>
  <div class="app">
    <AppHeader
      :title="t('appTitle')"
      :shortcut-hint="t('shortcutHint')"
      :settings-label="t('settingsOpen')"
      @open-settings="openSettings"
      @open-shortcuts="shortcutModalVisible = true"
    />

    <main class="layout">
      <SearchPanel
        :title="t('searchTitle')"
        :subtitle="t('searchSubtitle')"
        :search-button-label="t('searchButton')"
        :load-more-label="t('loadMore')"
        :keyword="searchKeyword"
        :per-source-limit="perSourceLimit"
        :enabled-sources="enabledSources"
        :interleaved-results="interleavedResults"
        :search-status="searchStatus"
        :is-track-downloading="isTrackDownloading"
        :set-search-input-ref="setSearchInputRef"
        :set-mini-list-ref="setMiniListRef"
        :source-label="sourceLabel"
        @update:keyword="updateSearchKeyword"
        @update:per-source-limit="updatePerSourceLimit"
        @toggle-source="updateEnabledSource"
        @submit-search="submitSearch"
        @load-more="requestMoreResults"
        @mini-scroll="onMiniScroll"
        @play-track="playSearchResult"
        @download-track="handleDownloadTrack"
      />

      <PlayerPanel
        :title="t('playerTitle')"
        :subtitle="t('playerSubtitle')"
        :current-track="currentTrack"
        :current-track-title="currentTrackTitle"
        :current-track-artist="currentTrackArtist"
        :current-track-cover="currentTrackCover"
        :current-track-quality="currentTrackQuality"
        :track-source-label="trackSourceLabel"
        :is-playing="isPlaying"
        :fav-active="favActive"
        :current-track-downloading="isTrackDownloading(currentTrack)"
        :player-status="playerStatus"
        :current-time-text="currentTimeText"
        :total-time-text="totalTimeText"
        :progress-ratio="progressRatio"
        :volume="volume"
        :lyrics-alt="lyricsAlt"
        :lyric-lines="lyricLines"
        :current-lyric-index="currentLyricIndex"
        :lyrics-empty="t('lyricsEmpty')"
        :set-audio-ref="setAudioRef"
        :set-lyrics-container-ref="setLyricsContainerRef"
        @toggle-favorite="onToggleFavoriteCurrent"
        @download-current="handleDownloadCurrent"
        @progress-click="onProgressClick"
        @play-prev="playNext('prev')"
        @toggle-play-pause="togglePlayPause"
        @play-next="playNext('next')"
        @update:volume="updateVolume"
        @volume-input="onVolumeInput"
        @audio-timeupdate="onAudioTimeUpdate"
        @audio-play="onAudioPlay"
        @audio-pause="onAudioPause"
        @audio-waiting="onAudioWaiting"
        @audio-canplay="onAudioCanPlay"
        @audio-ended="handleAudioEnded"
      />

      <PlaylistPanel
        :title="t('playlistTitle')"
        :tab-results-label="t('tabResults')"
        :tab-favorites-label="t('tabFavorites')"
        :tab-custom-lists-label="t('tabCustomLists')"
        :new-playlist-label="t('newPlaylist')"
        :active-tab="activeTab"
        :playlist-info-text="playlistInfoText"
        :selected-playlist-id="selectedPlaylistId"
        :playlists="playlists"
        :play-mode="playMode"
        :active-list="activeList"
        :current-track-uid="currentTrack?.uid || null"
        :set-playlist-main-ref="setPlaylistMainRef"
        :source-label="sourceLabel"
        :is-favorite="isFavorite"
        :is-track-downloading="isTrackDownloading"
        @switch-tab="switchTab"
        @update:selected-playlist-id="updateSelectedPlaylist"
        @add-current="addCurrentTrackToPlaylist"
        @open-new-playlist="playlistModalVisible = true"
        @select-play-mode="selectPlayMode"
        @playlist-scroll="onPlaylistMainScroll"
        @play-track="(tab, index, track) => playPlaylistTrack(tab, index, selectedPlaylistId, track)"
        @download-track="handleDownloadTrack"
        @toggle-favorite="onTrackFavoriteClick"
      />
    </main>
  </div>

  <SettingsModal
    :visible="settingsVisible"
    :title="t('settingsPageTitle')"
    :description="t('settingsPageDesc')"
    :back-label="t('settingsBack')"
    :save-label="t('settingsSave')"
    :cancel-label="t('modalCancel')"
    :general-title="t('settingsSectionGeneral')"
    :storage-title="t('settingsSectionStorage')"
    :download-history-title="t('downloadHistoryTitle')"
    :clear-done-label="t('downloadHistoryClearDone')"
    :language-label="t('settingsLanguage')"
    :language-zh-label="t('settingsLanguageZh')"
    :language-en-label="t('settingsLanguageEn')"
    :download-dir-label="t('settingsDownloadDir')"
    :cache-dir-label="t('settingsCacheDir')"
    :cache-limit-label="t('settingsCacheLimit')"
    :cache-limit-off-label="t('settingsCacheLimitOff')"
    :choose-dir-label="t('settingsChooseDir')"
    :use-default-label="t('settingsUseDefault')"
    :follow-default-label="t('settingsFollowDefault')"
    :effective-path-label="t('settingsCurrentEffectivePath')"
    :cache-stats-label="t('settingsCacheStats')"
    :cache-files-label="t('settingsCacheFiles')"
    :cache-size-label="t('settingsCacheSize')"
    :refresh-cache-label="t('loadMore')"
    :clear-cache-label="t('settingsClearCache')"
    :download-history-empty-label="t('downloadHistoryEmpty')"
    :download-open-folder-label="t('downloadOpenFolder')"
    :active-downloads="activeDownloads.length"
    :draft-language="settingsDraftLanguage"
    :draft-download-dir="settingsDraftDownloadDir"
    :draft-cache-dir="settingsDraftCacheDir"
    :draft-cache-limit-mb="settingsDraftCacheLimitMB"
    :default-download-dir="defaultDownloadDir"
    :default-cache-dir="defaultCacheDir"
    :effective-download-dir="effectiveDownloadDir"
    :effective-cache-dir="effectiveCacheDir"
    :cache-stats="cacheStats"
    :download-records="downloadRecords"
    :source-label="sourceLabel"
    :download-status-label="downloadStatusLabel"
    :format-bytes="formatBytes"
    :format-date-time="formatDateTime"
    :format-download-progress="formatDownloadProgress"
    @close="closeSettings"
    @save="saveSettings"
    @update:draft-language="settingsDraftLanguage = $event"
    @update:draft-download-dir="settingsDraftDownloadDir = $event"
    @update:draft-cache-dir="settingsDraftCacheDir = $event"
    @update:draft-cache-limit-mb="settingsDraftCacheLimitMB = $event"
    @choose-directory="chooseDirectory"
    @reset-directory="resetSettingsDraft"
    @refresh-cache="refreshCacheStats"
    @clear-cache="clearCacheFiles"
    @clear-completed-downloads="clearCompletedDownloads"
    @open-download-location="openDownloadLocation"
  />

  <PlaylistModal
    :visible="playlistModalVisible"
    :title="t('modalNewPlaylistTitle')"
    :description="t('modalNewPlaylistDesc')"
    :cancel-label="t('modalCancel')"
    :confirm-label="t('modalConfirm')"
    :playlist-name="playlistNameInput"
    @close="playlistModalVisible = false"
    @confirm="onCreatePlaylist"
    @update:playlist-name="updatePlaylistName"
  />

  <ShortcutModal
    :visible="shortcutModalVisible"
    :title="t('shortcutPanelTitle')"
    :description="t('shortcutPanelDesc')"
    :settings-title="t('settingsTitle')"
    :background-play-label="t('settingsBackgroundPlay')"
    :global-shortcut-label="t('settingsGlobalShortcutEnabled')"
    :close-behavior-label="t('settingsCloseBehavior')"
    :close-behavior-minimize-label="t('settingsCloseBehaviorMinimize')"
    :close-behavior-exit-label="t('settingsCloseBehaviorExit')"
    :shortcut-bindings-label="t('settingsShortcutBindings')"
    :media-session-state-label="t('settingsMediaSessionState')"
    :media-session-ready="mediaSessionReady"
    :control-settings="controlSettings"
    @close="shortcutModalVisible = false"
    @set-background-play="setBackgroundPlayEnabled"
    @set-global-shortcut="setGlobalShortcutEnabled"
    @set-close-behavior="setCloseBehavior"
    @set-shortcut-binding="(action, value) => updateShortcutBindings({ [action]: value })"
  />

  <div class="toast" :class="{ show: toastVisible }">{{ toastText }}</div>
</template>
