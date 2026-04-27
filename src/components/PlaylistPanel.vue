<script setup lang="ts">
import type { PlayContextType, PlayMode, Playlist, Source, Track } from "../types/music";

defineProps<{
  title: string;
  tabResultsLabel: string;
  tabFavoritesLabel: string;
  tabCustomListsLabel: string;
  newPlaylistLabel: string;
  activeTab: PlayContextType;
  playlistInfoText: string;
  selectedPlaylistId: string;
  playlists: Playlist[];
  playMode: PlayMode;
  activeList: Track[];
  currentTrackUid: string | null;
  setPlaylistMainRef: (el: HTMLDivElement | null) => void;
  sourceLabel: (source: Source) => string;
  isFavorite: (track: Track) => boolean;
  isTrackDownloading: (track: Track) => boolean;
}>();

const emit = defineEmits<{
  (event: "switch-tab", tab: PlayContextType): void;
  (event: "update:selected-playlist-id", value: string): void;
  (event: "add-current"): void;
  (event: "open-new-playlist"): void;
  (event: "select-play-mode", mode: PlayMode): void;
  (event: "playlist-scroll"): void;
  (event: "play-track", tab: PlayContextType, index: number, track: Track): void;
  (event: "download-track", track: Track): void;
  (event: "toggle-favorite", track: Track): void;
}>();

function onPlaylistChange(event: Event) {
  emit("update:selected-playlist-id", (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <section class="panel playlist-panel ripple-target">
    <div class="panel-header">
      <div class="panel-title">{{ title }}</div>
      <div class="playlist-tabs ripple-target">
        <div class="playlist-tab" :class="{ active: activeTab === 'results' }" @click="$emit('switch-tab', 'results')">{{ tabResultsLabel }}</div>
        <div class="playlist-tab" :class="{ active: activeTab === 'favorites' }" @click="$emit('switch-tab', 'favorites')">{{ tabFavoritesLabel }}</div>
        <div class="playlist-tab" :class="{ active: activeTab === 'playlist' }" @click="$emit('switch-tab', 'playlist')">{{ tabCustomListsLabel }}</div>
      </div>
    </div>
    <div :ref="setPlaylistMainRef" class="playlist-main" @scroll="$emit('playlist-scroll')">
      <div class="playlist-bar">
        <span class="playlist-info">{{ playlistInfoText }}</span>
        <div class="playlist-right-controls">
          <div v-if="activeTab === 'playlist'" class="playlist-select-row">
            <select :value="selectedPlaylistId" @change="onPlaylistChange">
              <option v-if="!playlists.length" value="">No playlist</option>
              <option v-for="playlist in playlists" :key="playlist.id" :value="playlist.id">{{ playlist.name }}</option>
            </select>
            <button class="btn btn-secondary btn-icon icon-btn ripple-target" title="Add current" @click="$emit('add-current')">
              <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v14h-2zM5 11h14v2H5z" /></svg>
            </button>
            <button class="btn btn-ghost ripple-target" @click="$emit('open-new-playlist')">{{ newPlaylistLabel }}</button>
          </div>
          <div class="playmode-row">
            <button class="playmode-btn ripple-target" :class="{ active: playMode === 'list' }" title="List" @click="$emit('select-play-mode', 'list')">LIST</button>
            <button class="playmode-btn ripple-target" :class="{ active: playMode === 'single' }" title="Single" @click="$emit('select-play-mode', 'single')">ONE</button>
            <button class="playmode-btn ripple-target" :class="{ active: playMode === 'shuffle' }" title="Shuffle" @click="$emit('select-play-mode', 'shuffle')">RAND</button>
          </div>
        </div>
      </div>
      <div class="playlist-list">
        <div v-for="(track, index) in activeList" :key="track.uid" class="track-item ripple-target" :class="{ playing: currentTrackUid === track.uid }">
          <div class="track-index">{{ index + 1 }}</div>
          <div class="track-meta" @click="$emit('play-track', activeTab, index, track)">
            <div class="track-meta-title">{{ track.title || "Unknown" }}</div>
            <div class="track-meta-sub">
              <span>{{ track.artist }}</span>
              <span><span class="source-dot" :class="track.source"></span> {{ sourceLabel(track.source) }}</span>
            </div>
          </div>
          <div class="track-actions">
            <button class="btn btn-secondary btn-icon icon-btn ripple-target" title="Play" @click="$emit('play-track', activeTab, index, track)">
              <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </button>
            <button
              class="btn btn-secondary btn-icon icon-btn ripple-target"
              :class="{ 'btn-fav-active': isTrackDownloading(track) }"
              :disabled="isTrackDownloading(track)"
              :title="isTrackDownloading(track) ? 'Downloading' : 'Download'"
              @click="$emit('download-track', track)"
            >
              <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v9.2l2.8-2.8 1.4 1.4-5.2 5.2-5.2-5.2 1.4-1.4 2.8 2.8zM5 18h14v2H5z" /></svg>
            </button>
            <button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': isFavorite(track) }" title="Favorite" @click="$emit('toggle-favorite', track)">
              <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
