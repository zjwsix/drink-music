<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { TEXT, type TextKey } from "./constants/text";
import type { Source, Track } from "./types/music";
import { usePlaybackSession } from "./composables/usePlaybackSession";
import { useLibrary } from "./composables/useLibrary";
import { useKeyboardShortcuts } from "./composables/useKeyboardShortcuts";
import { useMusicPlayer } from "./composables/useMusicPlayer";
import { usePlaybackUi } from "./composables/usePlaybackUi";
import { useMusicSearch } from "./composables/useMusicSearch";
import { useControlSettings } from "./composables/useControlSettings";
import { usePreferences } from "./composables/usePreferences";
import { useSystemControlBridge } from "./composables/useSystemControlBridge";
import { useToast } from "./composables/useToast";
import { useVisualEffects } from "./composables/useVisualEffects";
import type { PlayerControlAction, PlayerSnapshot } from "./types/systemControl";
import { emitTelemetry } from "./utils/telemetry";

// UI 交互状态：弹窗与常用 DOM 引用。
const shortcutModalVisible = ref(false);
const playlistModalVisible = ref(false);
const audioRef = ref<HTMLAudioElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const miniListRef = ref<HTMLDivElement | null>(null);
const playlistMainRef = ref<HTMLDivElement | null>(null);
const lyricsContainerRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

// 提示模块：统一 toast 展示。
const { toastVisible, toastText, showToast, clearToastTimer } = useToast();
const { savePlaybackSession, loadPlaybackSession, clearPlaybackSession } = usePlaybackSession();

// 偏好模块：语言、播放模式、音量和静音。
const { language, playMode, muted, volume, controlSettings, persistPreferences, loadPreferences, setLanguage } = usePreferences();

const t = (key: TextKey) => TEXT[language.value][key] ?? TEXT.zh[key] ?? key;

const { setBackgroundPlayEnabled, setCloseBehavior, setGlobalShortcutEnabled, updateShortcutBindings } = useControlSettings({
  controlSettings,
  persistPreferences,
});

// 搜索模块：统一管理检索状态与分页策略。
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

// 曲库模块：收藏、歌单、标签页与集合持久化。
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

// 播放模块：统一管理播放、歌词和进度状态。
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

const sourceTextKey: Record<Source, TextKey> = {
  migu: "sourceMigu",
  netease: "sourceNetease",
  qq: "sourceQQ",
  kuwo: "sourceKuwo",
};
const sourceLabel = (source: Source) => t(sourceTextKey[source]);
const trackSourceLabel = computed(() => (currentTrack.value ? sourceLabel(currentTrack.value.source) : ""));
const favActive = computed(() => isFavorite(currentTrack.value));
const mediaSessionReady = computed(() => ("mediaSession" in navigator) || ("__TAURI_INTERNALS__" in window));

// 视觉模块：统一处理背景粒子与点击涟漪。
const { setupParticles, setupRipple } = useVisualEffects({ canvasRef, audioLevel });

function onLanguageChange(lang: "zh" | "en") {
  setLanguage(lang);
}

function onBackgroundPlayChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  setBackgroundPlayEnabled(checked);
}

function onCloseBehaviorChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (value === "minimize_to_tray" || value === "exit_app") {
    setCloseBehavior(value);
  }
}

function onGlobalShortcutChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  setGlobalShortcutEnabled(checked);
}

function onShortcutBindingChange(action: "playPause" | "next" | "prev" | "mute", event: Event) {
  const value = (event.target as HTMLInputElement).value.trim().toUpperCase();
  if (!value) return;
  updateShortcutBindings({ [action]: value });
}

function onVolumeInput() {
  if (!audioRef.value) return;
  audioRef.value.volume = volume.value;
  persistPreferences();
}

function onCreatePlaylist() {
  createPlaylist();
  playlistModalVisible.value = false;
}

function onTrackFavoriteClick(track: Track) {
  toggleFavoriteTrack(track);
}

function onToggleFavoriteCurrent() {
  toggleFavoriteCurrent(currentTrack.value);
}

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
    if (duration > 0) audio.currentTime = Math.max(0, Math.min(targetTime, duration - 0.1));
    else audio.currentTime = Math.max(0, targetTime);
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

  if (session.queueType === "playlist" && session.playlistId) {
    selectedPlaylistId.value = session.playlistId;
  }
  switchTab(session.queueType);

  const list =
    session.queueType === "results"
      ? interleavedResults.value
      : session.queueType === "favorites"
        ? favorites.value
        : playlists.value.find((p) => p.id === (session.playlistId || selectedPlaylistId.value))?.tracks || [];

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
    emitTelemetry("session_restore_success", {
      queueType: session.queueType,
      index,
      trackUid: session.trackUid,
    });
    persistPlaybackSession(true);
  } catch (error) {
    console.error(error);
    emitTelemetry("session_restore_fail", {
      reason: "play_failed",
      queueType: session.queueType,
      trackUid: session.trackUid,
    });
    clearPlaybackSession();
  }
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

const { handleDownloadCurrent, switchTab, selectPlayMode } = usePlaybackUi({
  t,
  showToast,
  activeTab,
  selectedPlaylistId,
  playlists,
  playContext,
  playMode,
  persistPreferences,
  currentTrack,
});

async function onMiniScroll() {
  const element = miniListRef.value;
  if (!element || !canAutoLoadMore() || !enabledSourceList.value.length) return;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 10) {
    await requestMoreResults();
  }
}

async function onPlaylistMainScroll() {
  const element = playlistMainRef.value;
  if (!element || activeTab.value !== "results" || !canAutoLoadMore() || !enabledSourceList.value.length) return;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 10) {
    await requestMoreResults();
  }
}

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
  toggleFavoriteCurrent: onToggleFavoriteCurrent,
  toggleLyricsAlt,
});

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
      emitTelemetry("control_action_fail", {
        action,
        source,
        message: reason,
      });
    }
  } else if (action === "quit") {
    try {
      await invoke("quit_app");
    } catch (error) {
      success = false;
      reason = String((error as Error)?.message || error);
      emitTelemetry("control_action_fail", {
        action,
        source,
        message: reason,
      });
    }
  }

  const actionDoneTs = Date.now();
  const latencyMs = actionDoneTs - actionStartTs;
  const eventName = source === "shortcut" ? "shortcut_trigger" : source === "media_key" ? "media_key_trigger" : "tray_action_trigger";
  emitTelemetry(eventName, { action, source, success, reason, latencyMs });
}

const { registerBridge, syncControlSettings, syncPlayerSnapshot } = useSystemControlBridge({
  dispatchPlayerControl,
  onShortcutConflict: (payload) => {
    showToast(`${t("toastShortcutConflict")}: ${payload.combo}`);
  },
});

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

function onVisibilityChange() {
  emitTelemetry("app_visibility_change", { hidden: document.hidden });
}

function onBeforeUnload() {
  persistPlaybackSession(true);
}

let unregisterSystemBridge: (() => void) | null = null;

onMounted(() => {
  loadPreferences();
  loadCollections();

  document.title = t("appTitle");
  setIdleStatus();
  setPlayerIdleStatus();
  syncAudioPreferences(volume.value, muted.value);

  registerShortcuts();
  void registerBridge().then((unlisten) => {
    unregisterSystemBridge = unlisten;
  });
  setupParticles();
  setupRipple();
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("beforeunload", onBeforeUnload);
  void syncControlSettings(controlSettings.value);
  void syncPlayerSnapshot(buildPlayerSnapshot());

  void restorePlaybackSession();
});

onBeforeUnmount(() => {
  persistPlaybackSession(true);
  unregisterShortcuts();
  if (unregisterSystemBridge) unregisterSystemBridge();
  clearToastTimer();
  document.removeEventListener("visibilitychange", onVisibilityChange);
  window.removeEventListener("beforeunload", onBeforeUnload);
});

watch(
  () => [currentTrack.value?.uid, playContext.type, playContext.index, playContext.playlistId, playMode.value, volume.value, muted.value],
  () => {
    persistPlaybackSession();
    void syncPlayerSnapshot(buildPlayerSnapshot());
  },
);

watch(
  () => controlSettings.value,
  (next) => {
    void syncControlSettings(next);
  },
  { deep: true },
);
</script>

<template>
  <canvas ref="canvasRef" id="bg-canvas"></canvas>
  <div class="app">
    <header class="ripple-target">
        <div class="logo-area">
          <div class="logo-dot" aria-label="Drink Music">
            <svg class="icon-svg logo-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 4v11.5a2.75 2.75 0 1 1-1.5-2.46V6.2l9-2.2v9.5a2.75 2.75 0 1 1-1.5-2.46V5.92L9 7.35z" />
            </svg>
          </div>
          <div class="title-text"><h1>{{ t("appTitle") }}</h1></div>
        </div>
      <div class="header-controls">
        <div class="lang-toggle ripple-target">
          <button class="lang-btn" :class="{ active: language === 'zh' }" @click="onLanguageChange('zh')">ZH</button>
          <button class="lang-btn" :class="{ active: language === 'en' }" @click="onLanguageChange('en')">EN</button>
        </div>
        <div class="shortcut-hint">{{ t("shortcutHint") }}</div>
        <button class="shortcut-toggle-btn ripple-target" @click="shortcutModalVisible = true">KB</button>
      </div>
    </header>

    <main class="layout">
      <section class="panel search-panel ripple-target">
        <div class="panel-header">
          <div class="panel-title">{{ t("searchTitle") }}</div>
          <span class="chip">{{ t("searchSubtitle") }}</span>
        </div>
        <div class="search-panel-content">
          <div class="search-row ripple-target">
            <input ref="searchInputRef" v-model="searchKeyword" class="input" placeholder="song / artist" @keydown.enter="submitSearch" />
            <button class="btn ripple-target" @click="submitSearch">{{ t("searchButton") }}</button>
          </div>
          <div class="source-row">
            <label class="source-chip ripple-target" v-for="s in (['migu','netease','qq','kuwo'] as Source[])" :key="s">
              <span class="source-dot" :class="s"></span>
              <input type="checkbox" v-model="enabledSources[s]" />
              <span>{{ sourceLabel(s) }}</span>
            </label>
          </div>
          <div class="limit-row">
            <span>Limit {{ perSourceLimit }}</span>
            <select v-model.number="perSourceLimit">
              <option :value="10">10</option><option :value="20">20</option><option :value="30">30</option><option :value="50">50</option>
            </select>
            <button class="btn btn-secondary ripple-target" @click="requestMoreResults">{{ t("loadMore") }}</button>
          </div>
          <div class="search-stats"><span>{{ searchStatus }}</span><span>{{ interleavedResults.length }}</span></div>
          <div ref="miniListRef" class="search-results-mini" @scroll="onMiniScroll">
            <div class="search-mini-item ripple-target" v-for="(track, i) in interleavedResults" :key="track.uid" @click="playFromList('results', i)">
              <div class="mini-meta-main"><div class="mini-title">{{ track.title || "Unknown" }}</div><div class="mini-artist">{{ track.artist }}</div></div>
              <div class="mini-right"><div class="mini-badge">#{{ i + 1 }}</div><div class="mini-source"><span class="source-dot" :class="track.source"></span><span>{{ sourceLabel(track.source) }}</span></div></div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel player-panel ripple-target">
        <div class="panel-header"><div class="panel-title">{{ t("playerTitle") }}</div><span class="chip">{{ t("playerSubtitle") }}</span></div>
        <div class="player-top">
          <div class="cover-wrapper"><img v-if="currentTrackCover" :src="currentTrackCover" alt="cover" /><div v-else class="cover-placeholder">DISC</div></div>
          <div class="player-main">
            <div class="track-title-row">
              <div class="track-text">
                <div class="track-title">{{ currentTrackTitle }}</div><div class="track-artist">{{ currentTrackArtist }}</div>
                <div class="track-tags"><span v-if="currentTrack" class="source-pill"><span class="source-dot" :class="currentTrack.source"></span><span>{{ trackSourceLabel }}</span></span><span v-if="currentTrackQuality" class="lossless-pill">{{ currentTrackQuality }}</span></div>
              </div>
              <div class="player-actions"><div class="player-btn-row"><button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': favActive }" @click="onToggleFavoriteCurrent" title="Favorite"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="handleDownloadCurrent" title="Download"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v9.2l2.8-2.8 1.4 1.4-5.2 5.2-5.2-5.2 1.4-1.4 2.8 2.8zM5 18h14v2H5z" /></svg></button></div><div class="status-pill">{{ playerStatus }}</div></div>
            </div>
            <div class="player-controls">
              <div class="progress-row"><span class="progress-time">{{ currentTimeText }}</span><div class="progress-bar-wrapper ripple-target" @click="onProgressClick"><div class="progress-bar" :style="{ transform: `scaleX(${progressRatio})` }"></div><div class="progress-handle" :style="{ left: `${progressRatio * 100}%` }"></div></div><span class="progress-time">{{ totalTimeText }}</span></div>
              <div class="control-row"><div class="control-main"><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playNext('prev')" title="Previous"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h2v12H8zM17.5 18 10 12l7.5-6z" /></svg></button><button class="btn play-btn icon-btn ripple-target" @click="togglePlayPause" :title="isPlaying ? 'Pause' : 'Play'"><svg v-if="isPlaying" class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z" /></svg><svg v-else class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playNext('next')" title="Next"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6h2v12h-2zM6.5 18 14 12 6.5 6z" /></svg></button></div><div class="control-secondary"><span>Vol</span><input v-model.number="volume" class="volume-slider" type="range" min="0" max="1" step="0.01" @input="onVolumeInput" /></div></div>
            </div>
          </div>
        </div>
        <div ref="lyricsContainerRef" class="lyrics-container" :class="{ 'alt-style': lyricsAlt }"><div class="lyrics-inner"><div class="lyrics-title-line">{{ currentTrackTitle }}<span v-if="currentTrackArtist"> - {{ currentTrackArtist }}</span></div><div v-if="!lyricLines.length" class="lyrics-empty">{{ t("lyricsEmpty") }}</div><div v-else v-for="(line, i) in lyricLines" :key="`${line.time}-${i}`" class="lyrics-line" :data-index="i" :class="{ active: i === currentLyricIndex }">{{ line.text }}</div></div></div>
        <audio ref="audioRef" preload="metadata" crossorigin="anonymous" referrerpolicy="no-referrer" @timeupdate="onAudioTimeUpdate" @play="onAudioPlay" @pause="onAudioPause" @waiting="onAudioWaiting" @canplay="onAudioCanPlay" @ended="handleAudioEnded"></audio>
      </section>

      <section class="panel playlist-panel ripple-target">
        <div class="panel-header"><div class="panel-title">{{ t("playlistTitle") }}</div><div class="playlist-tabs ripple-target"><div class="playlist-tab" :class="{ active: activeTab === 'results' }" @click="switchTab('results')">{{ t("tabResults") }}</div><div class="playlist-tab" :class="{ active: activeTab === 'favorites' }" @click="switchTab('favorites')">{{ t("tabFavorites") }}</div><div class="playlist-tab" :class="{ active: activeTab === 'playlist' }" @click="switchTab('playlist')">{{ t("tabCustomLists") }}</div></div></div>
        <div ref="playlistMainRef" class="playlist-main" @scroll="onPlaylistMainScroll">
          <div class="playlist-bar">
            <span class="playlist-info">{{ playlistInfoText }}</span>
            <div class="playlist-right-controls">
              <div v-if="activeTab === 'playlist'" class="playlist-select-row"><select v-model="selectedPlaylistId"><option v-if="!playlists.length" value="">No playlist</option><option v-for="pl in playlists" :key="pl.id" :value="pl.id">{{ pl.name }}</option></select><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="addCurrentToPlaylist(currentTrack)" title="Add current"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v14h-2zM5 11h14v2H5z" /></svg></button><button class="btn btn-ghost ripple-target" @click="playlistModalVisible = true">{{ t("newPlaylist") }}</button></div>
              <div class="playmode-row"><button class="playmode-btn ripple-target" :class="{ active: playMode === 'list' }" @click="selectPlayMode('list')" title="List">LIST</button><button class="playmode-btn ripple-target" :class="{ active: playMode === 'single' }" @click="selectPlayMode('single')" title="Single">ONE</button><button class="playmode-btn ripple-target" :class="{ active: playMode === 'shuffle' }" @click="selectPlayMode('shuffle')" title="Shuffle">RAND</button></div>
            </div>
          </div>
          <div class="playlist-list">
            <div class="track-item ripple-target" v-for="(track, idx) in activeList" :key="track.uid" :class="{ playing: currentTrack?.uid === track.uid }">
              <div class="track-index">{{ idx + 1 }}</div>
              <div class="track-meta" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)"><div class="track-meta-title">{{ track.title || 'Unknown' }}</div><div class="track-meta-sub"><span>{{ track.artist }}</span><span><span class="source-dot" :class="track.source"></span> {{ sourceLabel(track.source) }}</span></div></div>
              <div class="track-actions"><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)" title="Play"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': isFavorite(track) }" @click="onTrackFavoriteClick(track)" title="Favorite"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg></button></div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>

  <div v-if="playlistModalVisible" class="modal-backdrop" @click.self="playlistModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header"><div class="modal-title-wrap">{{ t("modalNewPlaylistTitle") }}</div><button class="modal-close-btn" @click="playlistModalVisible = false">x</button></div>
      <p class="modal-desc">{{ t("modalNewPlaylistDesc") }}</p>
      <input v-model="playlistNameInput" placeholder="playlist name" @keydown.enter="onCreatePlaylist" />
      <div class="modal-actions"><button class="btn btn-ghost ripple-target" @click="playlistModalVisible = false">{{ t("modalCancel") }}</button><button class="btn btn-secondary ripple-target" @click="onCreatePlaylist">{{ t("modalConfirm") }}</button></div>
    </div>
  </div>

  <div v-if="shortcutModalVisible" class="modal-backdrop" @click.self="shortcutModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header"><div class="modal-title-wrap">{{ t("shortcutPanelTitle") }}</div><button class="modal-close-btn" @click="shortcutModalVisible = false">x</button></div>
      <p class="modal-desc">{{ t("shortcutPanelDesc") }}</p>
      <div class="settings-panel">
        <div class="settings-title">{{ t("settingsTitle") }}</div>
        <label class="settings-row">
          <span>{{ t("settingsBackgroundPlay") }}</span>
          <input type="checkbox" :checked="controlSettings.backgroundPlayEnabled" @change="onBackgroundPlayChange" />
        </label>
        <label class="settings-row">
          <span>{{ t("settingsGlobalShortcutEnabled") }}</span>
          <input type="checkbox" :checked="controlSettings.globalShortcutEnabled" @change="onGlobalShortcutChange" />
        </label>
        <label class="settings-row">
          <span>{{ t("settingsCloseBehavior") }}</span>
          <select :value="controlSettings.closeBehavior" @change="onCloseBehaviorChange">
            <option value="minimize_to_tray">{{ t("settingsCloseBehaviorMinimize") }}</option>
            <option value="exit_app">{{ t("settingsCloseBehaviorExit") }}</option>
          </select>
        </label>
        <div class="settings-shortcut">
          <span>{{ t("settingsShortcutBindings") }}</span>
          <label class="settings-shortcut-row">
            <span>Play/Pause</span>
            <input :value="controlSettings.shortcutBindings.playPause" @change="onShortcutBindingChange('playPause', $event)" />
          </label>
          <label class="settings-shortcut-row">
            <span>Next</span>
            <input :value="controlSettings.shortcutBindings.next" @change="onShortcutBindingChange('next', $event)" />
          </label>
          <label class="settings-shortcut-row">
            <span>Prev</span>
            <input :value="controlSettings.shortcutBindings.prev" @change="onShortcutBindingChange('prev', $event)" />
          </label>
          <label class="settings-shortcut-row">
            <span>Mute</span>
            <input :value="controlSettings.shortcutBindings.mute" @change="onShortcutBindingChange('mute', $event)" />
          </label>
        </div>
        <div class="settings-kv">
          <span>{{ t("settingsMediaSessionState") }}</span>
          <span>{{ mediaSessionReady ? "ON" : "OFF" }}</span>
        </div>
      </div>
      <div class="shortcut-grid"><div class="shortcut-card">Space play/pause</div><div class="shortcut-card">Arrow left/right seek</div><div class="shortcut-card">Arrow up/down volume</div><div class="shortcut-card">N/P next/prev</div><div class="shortcut-card">F favorite</div><div class="shortcut-card">M mute</div><div class="shortcut-card">L lyric fx</div><div class="shortcut-card">/ focus search</div></div>
    </div>
  </div>

  <div class="toast" :class="{ show: toastVisible }">{{ toastText }}</div>
</template>

<style scoped>
:global(:root) { --bg-dark:#02030a; --panel-glass:rgba(8,10,26,.32); --panel-glass-soft:rgba(10,14,35,.32); --accent:#f5c84c; --accent-red:#ff5c7a; --text-main:#f5f6ff; --text-sub:#a1a6d0; --border-subtle:rgba(255,255,255,.12); }
:global(body) { overflow:hidden; color:var(--text-main); }
:global(::selection) { background:rgba(110,190,255,.14); color:inherit; }
#bg-canvas { position:fixed; inset:0; width:100%; height:100%; z-index:0; pointer-events:none; background:#02030a; }
.app { position:relative; z-index:1; display:flex; flex-direction:column; height:calc(100vh - 32px); margin:16px; padding:10px; gap:10px; border-radius:20px; border:1px solid rgba(255,255,255,.14); background:rgba(0,0,0,.45); backdrop-filter:blur(12px); user-select:none; -webkit-user-select:none; }
.ripple-target,.btn,.track-item,.search-mini-item { position:relative; overflow:hidden; }
.input,.modal input,.lyrics-container,.lyrics-line,.lyrics-title-line,.track-title,.track-artist { user-select:text; -webkit-user-select:text; }
header { display:flex; align-items:center; justify-content:space-between; padding:8px 12px; border-radius:14px; border:1px solid var(--border-subtle); background:rgba(7,10,30,.9); }
.logo-area { display:flex; align-items:center; gap:10px; } .logo-dot { width:38px; height:38px; border-radius:999px; display:grid; place-items:center; background:var(--accent); color:#1b1303; font-weight:700; }
.logo-svg { width:20px; height:20px; }
.title-text h1 { margin:0; font-size:17px; }
.header-controls { display:flex; align-items:center; gap:10px; font-size:11px; color:var(--text-sub); }
.lang-toggle { display:inline-flex; border:1px solid rgba(255,255,255,.2); border-radius:999px; padding:2px; }
.lang-btn { border:0; background:transparent; color:var(--text-sub); padding:3px 9px; border-radius:999px; cursor:pointer; } .lang-btn.active { background:rgba(245,200,76,.25); color:#f9deb0; box-shadow:inset 0 0 0 1px rgba(245,200,76,.45); }
.shortcut-toggle-btn { width:30px; height:30px; border-radius:999px; border:0; background:rgba(0,0,0,.4); color:var(--text-main); cursor:pointer; }
.layout { flex:1; min-height:0; display:grid; grid-template-columns:minmax(260px,.85fr) minmax(360px,1.5fr) minmax(260px,.85fr); gap:10px; }
.panel { display:flex; flex-direction:column; min-height:0; padding:10px; border-radius:16px; border:1px solid var(--border-subtle); background:var(--panel-glass-soft); }
.panel-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; } .panel-title { font-weight:600; }
.chip { font-size:10px; color:var(--text-sub); border:1px solid rgba(255,255,255,.15); padding:2px 8px; border-radius:999px; }
.btn { border:0; border-radius:999px; padding:6px 12px; background:var(--accent); color:#221603; cursor:pointer; } .btn-secondary { background:rgba(95,120,190,.95); color:#fff; } .btn-ghost { background:transparent; border:1px solid rgba(255,255,255,.22); color:var(--text-sub); } .btn-icon { width:28px; height:28px; padding:0; display:inline-flex; justify-content:center; align-items:center; } .btn-fav-active { background:rgba(255,92,122,.2); color:#ffc3d0; box-shadow:inset 0 0 0 1px rgba(255,92,122,.45); }
.icon-btn { font-size:0; line-height:0; }
.icon-svg { width:14px; height:14px; fill:currentColor; stroke:currentColor; stroke-width:.6; vector-effect:non-scaling-stroke; }
.input { flex:1; border-radius:999px; border:1px solid rgba(255,255,255,.2); background:rgba(5,7,20,.85); color:#fff; padding:7px 10px; }
.search-panel-content { display:flex; flex-direction:column; gap:6px; min-height:0; } .search-row { display:flex; gap:6px; align-items:center; } .source-row { display:flex; flex-wrap:wrap; gap:6px; font-size:11px; } .source-chip { display:inline-flex; align-items:center; gap:4px; border:1px solid rgba(255,255,255,.16); border-radius:999px; padding:4px 8px; }
.source-dot { width:8px; height:8px; border-radius:50%; display:inline-block; box-shadow:0 0 5px currentColor; } .source-dot.migu { background:#ffb74d; color:#ffb74d; } .source-dot.netease { background:#ff6b6b; color:#ff6b6b; } .source-dot.qq { background:#4dd0e1; color:#4dd0e1; } .source-dot.kuwo { background:#ba68c8; color:#ba68c8; }
.limit-row { display:flex; gap:6px; align-items:center; justify-content:space-between; color:var(--text-sub); font-size:11px; } .limit-row select { border-radius:999px; background:rgba(5,7,24,.85); border:1px solid rgba(255,255,255,.2); color:#fff; padding:3px 8px; }
.search-stats { display:flex; justify-content:space-between; color:var(--text-sub); font-size:11px; } .search-results-mini { flex:1; min-height:0; overflow-y:auto; padding-right:4px; }
.search-mini-item { display:flex; justify-content:space-between; align-items:center; padding:6px 8px; margin-bottom:4px; border-radius:10px; background:rgba(8,10,32,.8); cursor:pointer; } .mini-meta-main { display:flex; flex-direction:column; overflow:hidden; } .mini-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .mini-artist { color:var(--text-sub); font-size:10px; } .mini-right { display:flex; flex-direction:column; align-items:flex-end; } .mini-badge { font-size:10px; padding:2px 6px; border-radius:999px; background:rgba(0,0,0,.4); } .mini-source { display:flex; align-items:center; gap:3px; font-size:9px; }
.player-top { display:flex; gap:10px; min-height:165px; } .cover-wrapper { width:120px; height:120px; border-radius:12px; overflow:hidden; background:rgba(20,22,35,.9); display:grid; place-items:center; } .cover-wrapper img { width:100%; height:100%; object-fit:cover; } .cover-placeholder { color:var(--text-sub); }
.player-main { flex:1; display:flex; flex-direction:column; gap:6px; } .track-title-row { display:flex; justify-content:space-between; gap:6px; } .track-title { font-size:18px; font-weight:600; } .track-artist { font-size:12px; color:var(--text-sub); } .track-tags { display:flex; gap:4px; margin-top:4px; } .source-pill { border:1px solid rgba(255,255,255,.18); border-radius:999px; padding:2px 8px; display:inline-flex; gap:4px; align-items:center; } .lossless-pill { border:1px solid rgba(164,255,224,.6); color:#65f7c4; background:rgba(13,82,60,.8); border-radius:999px; padding:2px 8px; }
.player-actions { display:flex; flex-direction:column; align-items:flex-end; gap:6px; } .player-btn-row { display:flex; gap:4px; } .status-pill { border:1px solid rgba(255,255,255,.18); border-radius:999px; padding:2px 8px; color:var(--text-sub); font-size:11px; }
.player-controls { display:flex; flex-direction:column; gap:6px; } .progress-row { display:flex; align-items:center; gap:6px; } .progress-time { width:42px; text-align:center; color:var(--text-sub); font-size:11px; } .progress-bar-wrapper { flex:1; height:6px; border-radius:999px; background:rgba(5,7,22,.9); position:relative; cursor:pointer; overflow:hidden; } .progress-bar { position:absolute; inset:0; transform-origin:left center; background:linear-gradient(90deg,#ff7bb0,#f5c84c,#4ac8ff); } .progress-handle { position:absolute; top:50%; width:10px; height:10px; border-radius:50%; background:#fffbe3; border:2px solid #e6a52b; transform:translate(-50%,-50%); }
.control-row { display:flex; justify-content:space-between; align-items:center; } .control-main { display:flex; gap:6px; } .play-btn { width:44px; } .play-btn .icon-svg { width:16px; height:16px; } .control-secondary { display:flex; align-items:center; gap:4px; } .volume-slider { width:100px; }
.lyrics-container { flex:1; min-height:0; margin-top:6px; border:1px solid rgba(255,255,255,.16); border-radius:12px; overflow-y:auto; padding:10px; background:rgba(4,6,20,.72); } .lyrics-container.alt-style { box-shadow:inset 0 0 0 1px rgba(104,184,255,.45), 0 0 14px rgba(104,184,255,.2); } .lyrics-inner { text-align:center; max-width:520px; margin:0 auto; } .lyrics-title-line { font-size:13px; color:var(--text-sub); margin-bottom:8px; } .lyrics-line { margin:4px 0; opacity:.55; transition:all .2s ease; } .lyrics-line.active { opacity:1; transform:scale(1.05); color:#fff7d5; } .lyrics-empty { color:var(--text-sub); margin-top:18px; }
.playlist-main { flex:1; min-height:0; overflow-y:auto; display:flex; flex-direction:column; } .playlist-tabs { display:inline-flex; border:1px solid rgba(255,255,255,.2); border-radius:999px; padding:2px; } .playlist-tab { padding:3px 10px; border-radius:999px; cursor:pointer; color:var(--text-sub); } .playlist-tab.active { background:rgba(110,190,255,.22); color:#cfe8ff; box-shadow:inset 0 0 0 1px rgba(110,190,255,.45); font-weight:600; }
.playlist-bar { display:flex; align-items:center; justify-content:space-between; gap:6px; position:sticky; top:0; padding-bottom:4px; margin-bottom:4px; border-bottom:1px solid rgba(255,255,255,.08); background:rgba(7,10,30,.95); } .playlist-info { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-sub); font-size:11px; } .playlist-right-controls,.playlist-select-row,.playmode-row { display:flex; gap:6px; align-items:center; } .playlist-select-row select { border-radius:999px; background:rgba(5,7,24,.85); border:1px solid rgba(255,255,255,.2); color:#fff; padding:3px 8px; font-size:11px; }
.playmode-btn { border:0; min-width:44px; height:24px; padding:0 8px; border-radius:999px; background:rgba(0,0,0,.35); color:var(--text-sub); cursor:pointer; font-size:10px; font-weight:700; letter-spacing:.03em; } .playmode-btn.active { background:rgba(110,190,255,.22); color:#cfe8ff; box-shadow:inset 0 0 0 1px rgba(110,190,255,.45); }
.track-item { display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:6px; padding:6px 8px; margin-bottom:4px; border-radius:10px; background:rgba(7,11,34,.86); border:1px solid transparent; transition:border-color .2s ease, box-shadow .2s ease, background .2s ease; } .track-item.playing { box-shadow:0 0 0 1px rgba(245,200,76,.38); border-color:rgba(245,200,76,.38); background:rgba(18,22,46,.92); } .track-index { width:24px; text-align:right; color:var(--text-sub); } .track-meta-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .track-meta-sub { display:flex; justify-content:space-between; color:var(--text-sub); font-size:10px; } .track-actions { display:flex; gap:4px; } .track-actions .btn-icon { width:24px; height:24px; }
.modal-backdrop { position:fixed; inset:0; z-index:1200; display:flex; justify-content:center; align-items:center; background:rgba(2,4,10,.58); } .modal { width:min(420px,calc(100vw - 28px)); background:rgba(8,10,30,.95); border:1px solid rgba(255,255,255,.16); border-radius:14px; padding:14px; } .modal-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; } .modal-close-btn { border:0; background:transparent; color:var(--text-sub); cursor:pointer; } .modal-desc { margin:0 0 8px; color:var(--text-sub); font-size:12px; } .modal input { width:100%; border-radius:10px; border:1px solid rgba(255,255,255,.2); background:rgba(5,7,22,.8); color:#fff; padding:8px 10px; } .modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; } .shortcut-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; } .shortcut-card { border:1px solid rgba(255,255,255,.12); border-radius:10px; padding:8px; font-size:11px; color:var(--text-sub); }
.settings-panel { border:1px solid rgba(255,255,255,.16); border-radius:10px; padding:10px; margin-bottom:10px; display:flex; flex-direction:column; gap:8px; }
.settings-title { font-size:12px; color:#fff; font-weight:600; }
.settings-row { display:flex; align-items:center; justify-content:space-between; gap:10px; color:var(--text-sub); font-size:11px; }
.settings-row input[type="checkbox"] { width:auto; padding:0; }
.settings-row select { border-radius:8px; background:rgba(5,7,22,.8); border:1px solid rgba(255,255,255,.2); color:#fff; padding:4px 6px; }
.settings-kv { display:flex; justify-content:space-between; gap:8px; font-size:10px; color:var(--text-sub); }
.settings-shortcut { display:flex; flex-direction:column; gap:6px; font-size:10px; color:var(--text-sub); }
.settings-shortcut-row { display:grid; grid-template-columns:80px 1fr; align-items:center; gap:8px; }
.settings-shortcut-row input { border-radius:8px; border:1px solid rgba(255,255,255,.2); background:rgba(5,7,22,.8); color:#fff; padding:4px 6px; }
.toast { position:fixed; left:50%; bottom:18px; transform:translateX(-50%); z-index:1500; padding:8px 14px; border-radius:999px; background:rgba(8,10,26,.96); border:1px solid rgba(255,255,255,.15); font-size:11px; opacity:0; pointer-events:none; transition:opacity .2s ease, transform .2s ease; } .toast.show { opacity:1; transform:translateX(-50%) translateY(-4px); }
:global(.ripple-circle),:global(.ripple-circle-inner) { position:absolute; border-radius:50%; pointer-events:none; transform:translate(-50%,-50%) scale(0); opacity:.9; z-index:20; } :global(.ripple-circle) { border:2px solid rgba(255,223,140,.85); background:radial-gradient(circle,rgba(255,250,220,.45),rgba(255,223,140,0)); animation:rippleOuter .75s cubic-bezier(.22,.61,.36,1) forwards; } :global(.ripple-circle-inner) { border:1px solid rgba(130,196,255,.9); background:radial-gradient(circle,rgba(255,255,255,.35),rgba(102,196,255,0)); animation:rippleInner .75s cubic-bezier(.22,.61,.36,1) forwards; }
@keyframes rippleOuter { to { transform:translate(-50%,-50%) scale(2.4); opacity:0; } } @keyframes rippleInner { to { transform:translate(-50%,-50%) scale(1.8); opacity:0; } }
@media (max-width:1180px) { .layout { grid-template-columns:1fr 1fr; grid-template-areas:\"search player\" \"playlist playlist\"; } .search-panel { grid-area:search; } .player-panel { grid-area:player; } .playlist-panel { grid-area:playlist; } }
@media (max-width:920px) { .app { min-height:calc(100vh - 32px); height:auto; overflow-y:auto; } .layout { grid-template-columns:1fr; grid-template-areas:\"search\" \"player\" \"playlist\"; } .shortcut-hint { display:none; } .player-top { flex-direction:column; } .cover-wrapper { width:100%; height:190px; } }
</style>





