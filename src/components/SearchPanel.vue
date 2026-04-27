<script setup lang="ts">
import type { Source, Track } from "../types/music";

const props = defineProps<{
  title: string;
  subtitle: string;
  searchButtonLabel: string;
  loadMoreLabel: string;
  keyword: string;
  perSourceLimit: number;
  enabledSources: Record<Source, boolean>;
  interleavedResults: Track[];
  searchStatus: string;
  isTrackDownloading: (track: Track) => boolean;
  setSearchInputRef: (el: HTMLInputElement | null) => void;
  setMiniListRef: (el: HTMLDivElement | null) => void;
  sourceLabel: (source: Source) => string;
}>();

const emit = defineEmits<{
  (event: "update:keyword", value: string): void;
  (event: "update:per-source-limit", value: number): void;
  (event: "toggle-source", source: Source, checked: boolean): void;
  (event: "submit-search"): void;
  (event: "load-more"): void;
  (event: "mini-scroll"): void;
  (event: "play-track", index: number): void;
  (event: "download-track", track: Track): void;
}>();

const sources: Source[] = ["migu", "netease", "qq", "kuwo"];

function onKeywordInput(event: Event) {
  emit("update:keyword", (event.target as HTMLInputElement).value);
}

function onLimitChange(event: Event) {
  emit("update:per-source-limit", Number((event.target as HTMLSelectElement).value));
}

function onSourceToggle(source: Source, event: Event) {
  emit("toggle-source", source, (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <section class="panel search-panel ripple-target">
    <div class="panel-header">
      <div class="panel-title">{{ title }}</div>
      <span class="chip">{{ subtitle }}</span>
    </div>
    <div class="search-panel-content">
      <div class="search-row ripple-target">
        <input
          :ref="setSearchInputRef"
          :value="keyword"
          class="input"
          placeholder="song / artist"
          @input="onKeywordInput"
          @keydown.enter="$emit('submit-search')"
        />
        <button class="btn ripple-target" @click="$emit('submit-search')">{{ searchButtonLabel }}</button>
      </div>
      <div class="source-row">
        <label v-for="source in sources" :key="source" class="source-chip ripple-target">
          <span class="source-dot" :class="source"></span>
          <input type="checkbox" :checked="props.enabledSources[source]" @change="onSourceToggle(source, $event)" />
          <span>{{ sourceLabel(source) }}</span>
        </label>
      </div>
      <div class="limit-row">
        <span>Limit {{ perSourceLimit }}</span>
        <select :value="perSourceLimit" @change="onLimitChange">
          <option :value="10">10</option>
          <option :value="20">20</option>
          <option :value="30">30</option>
          <option :value="50">50</option>
        </select>
        <button class="btn btn-secondary ripple-target" @click="$emit('load-more')">{{ loadMoreLabel }}</button>
      </div>
      <div class="search-stats">
        <span>{{ searchStatus }}</span>
        <span>{{ interleavedResults.length }}</span>
      </div>
      <div :ref="setMiniListRef" class="search-results-mini" @scroll="$emit('mini-scroll')">
        <div
          v-for="(track, index) in interleavedResults"
          :key="track.uid"
          class="search-mini-item ripple-target"
          @click="$emit('play-track', index)"
        >
          <div class="mini-meta-main">
            <div class="mini-title">{{ track.title || "Unknown" }}</div>
            <div class="mini-artist">{{ track.artist }}</div>
          </div>
          <div class="mini-right">
            <div class="mini-badge">#{{ index + 1 }}</div>
            <div class="mini-source">
              <span class="source-dot" :class="track.source"></span>
              <span>{{ sourceLabel(track.source) }}</span>
            </div>
            <button
              class="btn btn-secondary btn-icon icon-btn ripple-target"
              :class="{ 'btn-fav-active': isTrackDownloading(track) }"
              :disabled="isTrackDownloading(track)"
              :title="isTrackDownloading(track) ? 'Downloading' : 'Download'"
              @click.stop="$emit('download-track', track)"
            >
              <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v9.2l2.8-2.8 1.4 1.4-5.2 5.2-5.2-5.2 1.4-1.4 2.8 2.8zM5 18h14v2H5z" /></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
