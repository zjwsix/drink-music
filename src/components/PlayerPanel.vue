<script setup lang="ts">
import type { LyricLine, Track } from "../types/music";

defineProps<{
  title: string;
  subtitle: string;
  currentTrack: Track | null;
  currentTrackTitle: string;
  currentTrackArtist: string;
  currentTrackCover: string | null;
  currentTrackQuality: string | null;
  trackSourceLabel: string;
  isPlaying: boolean;
  favActive: boolean;
  currentTrackDownloading: boolean;
  playerStatus: string;
  currentTimeText: string;
  totalTimeText: string;
  progressRatio: number;
  volume: number;
  lyricsAlt: boolean;
  lyricLines: LyricLine[];
  currentLyricIndex: number;
  lyricsEmpty: string;
  setAudioRef: (el: HTMLAudioElement | null) => void;
  setLyricsContainerRef: (el: HTMLDivElement | null) => void;
}>();

const emit = defineEmits<{
  (event: "toggle-favorite"): void;
  (event: "download-current"): void;
  (event: "progress-click", mouseEvent: MouseEvent): void;
  (event: "play-prev"): void;
  (event: "toggle-play-pause"): void;
  (event: "play-next"): void;
  (event: "update:volume", value: number): void;
  (event: "volume-input"): void;
  (event: "audio-timeupdate"): void;
  (event: "audio-play"): void;
  (event: "audio-pause"): void;
  (event: "audio-waiting"): void;
  (event: "audio-canplay"): void;
  (event: "audio-ended"): void;
}>();

function onVolumeInput(event: Event) {
  emit("update:volume", Number((event.target as HTMLInputElement).value));
  emit("volume-input");
}
</script>

<template>
  <section class="panel player-panel ripple-target">
    <div class="panel-header">
      <div class="panel-title">{{ title }}</div>
      <span class="chip">{{ subtitle }}</span>
    </div>
    <div class="player-top">
      <div class="cover-wrapper">
        <img v-if="currentTrackCover" :src="currentTrackCover" alt="cover" />
        <div v-else class="cover-placeholder">DISC</div>
      </div>
      <div class="player-main">
        <div class="track-title-row">
          <div class="track-text">
            <div class="track-title">{{ currentTrackTitle }}</div>
            <div class="track-artist">{{ currentTrackArtist }}</div>
            <div class="track-tags">
              <span v-if="currentTrack" class="source-pill">
                <span class="source-dot" :class="currentTrack.source"></span>
                <span>{{ trackSourceLabel }}</span>
              </span>
              <span v-if="currentTrackQuality" class="lossless-pill">{{ currentTrackQuality }}</span>
            </div>
          </div>
          <div class="player-actions">
            <div class="player-btn-row">
              <button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': favActive }" title="Favorite" @click="$emit('toggle-favorite')">
                <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg>
              </button>
              <button
                class="btn btn-secondary btn-icon icon-btn ripple-target"
                :class="{ 'btn-fav-active': currentTrackDownloading }"
                :disabled="currentTrackDownloading"
                :title="currentTrackDownloading ? 'Downloading' : 'Download'"
                @click="$emit('download-current')"
              >
                <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v9.2l2.8-2.8 1.4 1.4-5.2 5.2-5.2-5.2 1.4-1.4 2.8 2.8zM5 18h14v2H5z" /></svg>
              </button>
            </div>
            <div class="status-pill">{{ playerStatus }}</div>
          </div>
        </div>
        <div class="player-controls">
          <div class="progress-row">
            <span class="progress-time">{{ currentTimeText }}</span>
            <div class="progress-bar-wrapper ripple-target" @click="$emit('progress-click', $event)">
              <div class="progress-bar" :style="{ transform: `scaleX(${progressRatio})` }"></div>
              <div class="progress-handle" :style="{ left: `${progressRatio * 100}%` }"></div>
            </div>
            <span class="progress-time">{{ totalTimeText }}</span>
          </div>
          <div class="control-row">
            <div class="control-main">
              <button class="btn btn-secondary btn-icon icon-btn ripple-target" title="Previous" @click="$emit('play-prev')">
                <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h2v12H8zM17.5 18 10 12l7.5-6z" /></svg>
              </button>
              <button class="btn play-btn icon-btn ripple-target" :title="isPlaying ? 'Pause' : 'Play'" @click="$emit('toggle-play-pause')">
                <svg v-if="isPlaying" class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z" /></svg>
                <svg v-else class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              </button>
              <button class="btn btn-secondary btn-icon icon-btn ripple-target" title="Next" @click="$emit('play-next')">
                <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6h2v12h-2zM6.5 18 14 12 6.5 6z" /></svg>
              </button>
            </div>
            <div class="control-secondary">
              <span>Vol</span>
              <input
                class="volume-slider"
                type="range"
                min="0"
                max="1"
                step="0.01"
                :value="volume"
                @input="onVolumeInput"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
    <div :ref="setLyricsContainerRef" class="lyrics-container" :class="{ 'alt-style': lyricsAlt }">
      <div class="lyrics-inner">
        <div class="lyrics-title-line">{{ currentTrackTitle }}<span v-if="currentTrackArtist"> - {{ currentTrackArtist }}</span></div>
        <div v-if="!lyricLines.length" class="lyrics-empty">{{ lyricsEmpty }}</div>
        <div v-for="(line, index) in lyricLines" :key="`${line.time}-${index}`" class="lyrics-line" :data-index="index" :class="{ active: index === currentLyricIndex }">
          {{ line.text }}
        </div>
      </div>
    </div>
    <audio
      :ref="setAudioRef"
      preload="metadata"
      crossorigin="anonymous"
      referrerpolicy="no-referrer"
      @timeupdate="$emit('audio-timeupdate')"
      @play="$emit('audio-play')"
      @pause="$emit('audio-pause')"
      @waiting="$emit('audio-waiting')"
      @canplay="$emit('audio-canplay')"
      @ended="$emit('audio-ended')"
    ></audio>
  </section>
</template>
