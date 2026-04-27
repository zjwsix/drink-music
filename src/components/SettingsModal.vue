<script setup lang="ts">
import type { DownloadRecord, Source } from "../types/music";

defineProps<{
  visible: boolean;
  title: string;
  description: string;
  backLabel: string;
  saveLabel: string;
  cancelLabel: string;
  generalTitle: string;
  storageTitle: string;
  downloadHistoryTitle: string;
  clearDoneLabel: string;
  languageLabel: string;
  languageZhLabel: string;
  languageEnLabel: string;
  downloadDirLabel: string;
  cacheDirLabel: string;
  cacheLimitLabel: string;
  cacheLimitOffLabel: string;
  chooseDirLabel: string;
  useDefaultLabel: string;
  followDefaultLabel: string;
  effectivePathLabel: string;
  cacheStatsLabel: string;
  cacheFilesLabel: string;
  cacheSizeLabel: string;
  refreshCacheLabel: string;
  clearCacheLabel: string;
  downloadHistoryEmptyLabel: string;
  downloadOpenFolderLabel: string;
  activeDownloads: number;
  draftLanguage: "zh" | "en";
  draftDownloadDir: string;
  draftCacheDir: string;
  draftCacheLimitMB: number;
  defaultDownloadDir: string;
  defaultCacheDir: string;
  effectiveDownloadDir: string;
  effectiveCacheDir: string;
  cacheStats: { rootPath: string; fileCount: number; totalBytes: number };
  downloadRecords: DownloadRecord[];
  sourceLabel: (source: Source) => string;
  downloadStatusLabel: (status: DownloadRecord["status"]) => string;
  formatBytes: (bytes: number) => string;
  formatDateTime: (timestamp: number) => string;
  formatDownloadProgress: (progress: number) => string;
}>();

const emit = defineEmits<{
  (event: "close"): void;
  (event: "save"): void;
  (event: "update:draft-language", value: "zh" | "en"): void;
  (event: "update:draft-download-dir", value: string): void;
  (event: "update:draft-cache-dir", value: string): void;
  (event: "update:draft-cache-limit-mb", value: number): void;
  (event: "choose-directory", target: "download" | "cache"): void;
  (event: "reset-directory", target: "download" | "cache"): void;
  (event: "refresh-cache"): void;
  (event: "clear-cache"): void;
  (event: "clear-completed-downloads"): void;
  (event: "open-download-location", path: string): void;
}>();

function onDownloadDirInput(event: Event) {
  emit("update:draft-download-dir", (event.target as HTMLInputElement).value);
}

function onCacheDirInput(event: Event) {
  emit("update:draft-cache-dir", (event.target as HTMLInputElement).value);
}

function onCacheLimitChange(event: Event) {
  emit("update:draft-cache-limit-mb", Number((event.target as HTMLSelectElement).value));
}
</script>

<template>
  <div v-if="visible" class="settings-overlay">
    <div class="settings-shell ripple-target">
      <div class="settings-header">
        <div>
          <div class="panel-title">{{ title }}</div>
          <div class="settings-subtitle">{{ description }}</div>
        </div>
        <button class="btn btn-ghost ripple-target" @click="$emit('close')">{{ backLabel }}</button>
      </div>

      <div class="settings-content">
        <section class="settings-card">
          <div class="settings-card-title">{{ generalTitle }}</div>
          <div class="settings-row settings-row-stack">
            <span>{{ languageLabel }}</span>
            <div class="settings-language-group">
              <button class="lang-btn" :class="{ active: draftLanguage === 'zh' }" @click="$emit('update:draft-language', 'zh')">{{ languageZhLabel }}</button>
              <button class="lang-btn" :class="{ active: draftLanguage === 'en' }" @click="$emit('update:draft-language', 'en')">{{ languageEnLabel }}</button>
            </div>
          </div>
        </section>

        <section class="settings-card">
          <div class="settings-card-title">{{ storageTitle }}</div>

          <div class="settings-field">
            <label class="settings-row settings-row-stack">
              <span>{{ downloadDirLabel }}</span>
              <input class="settings-input" :value="draftDownloadDir" :placeholder="defaultDownloadDir" @input="onDownloadDirInput" />
            </label>
            <div class="settings-actions">
              <button class="btn btn-secondary ripple-target" @click="$emit('choose-directory', 'download')">{{ chooseDirLabel }}</button>
              <button class="btn btn-ghost ripple-target" @click="$emit('reset-directory', 'download')">{{ useDefaultLabel }}</button>
            </div>
            <div class="settings-helper">{{ followDefaultLabel }}</div>
            <div class="settings-effective">{{ effectivePathLabel }}: {{ effectiveDownloadDir || "-" }}</div>
          </div>

          <div class="settings-field">
            <label class="settings-row settings-row-stack">
              <span>{{ cacheDirLabel }}</span>
              <input class="settings-input" :value="draftCacheDir" :placeholder="defaultCacheDir" @input="onCacheDirInput" />
            </label>
            <div class="settings-actions">
              <button class="btn btn-secondary ripple-target" @click="$emit('choose-directory', 'cache')">{{ chooseDirLabel }}</button>
              <button class="btn btn-ghost ripple-target" @click="$emit('reset-directory', 'cache')">{{ useDefaultLabel }}</button>
            </div>
            <div class="settings-helper">{{ followDefaultLabel }}</div>
            <div class="settings-effective">{{ effectivePathLabel }}: {{ effectiveCacheDir || "-" }}</div>
          </div>

          <div class="settings-field settings-stats">
            <div class="settings-card-title">{{ cacheStatsLabel }}</div>
            <div class="settings-kv">
              <span>{{ cacheLimitLabel }}</span>
              <select class="settings-input settings-select" :value="draftCacheLimitMB" @change="onCacheLimitChange">
                <option :value="0">{{ cacheLimitOffLabel }}</option>
                <option :value="128">128 MB</option>
                <option :value="512">512 MB</option>
                <option :value="1024">1 GB</option>
                <option :value="2048">2 GB</option>
              </select>
            </div>
            <div class="settings-kv">
              <span>{{ cacheFilesLabel }}</span>
              <span>{{ cacheStats.fileCount }}</span>
            </div>
            <div class="settings-kv">
              <span>{{ cacheSizeLabel }}</span>
              <span>{{ formatBytes(cacheStats.totalBytes) }}</span>
            </div>
            <div class="settings-effective">{{ effectivePathLabel }}: {{ cacheStats.rootPath || effectiveCacheDir || "-" }}</div>
            <div class="settings-actions">
              <button class="btn btn-secondary ripple-target" @click="$emit('refresh-cache')">{{ refreshCacheLabel }}</button>
              <button class="btn btn-ghost ripple-target" @click="$emit('clear-cache')">{{ clearCacheLabel }}</button>
            </div>
          </div>
        </section>

        <section class="settings-card">
          <div class="settings-header-inline">
            <div class="settings-card-title">{{ downloadHistoryTitle }}</div>
            <button class="btn btn-ghost ripple-target" @click="$emit('clear-completed-downloads')">{{ clearDoneLabel }}</button>
          </div>
          <div v-if="activeDownloads" class="settings-helper">Active: {{ activeDownloads }}</div>
          <div v-if="!downloadRecords.length" class="settings-helper">{{ downloadHistoryEmptyLabel }}</div>
          <div v-else class="download-history-list">
            <div v-for="record in downloadRecords" :key="record.id" class="download-history-item">
              <div class="download-history-main">
                <div class="download-history-title">{{ record.artist }} - {{ record.title }}</div>
                <div class="download-history-meta">
                  <span>{{ sourceLabel(record.source) }}</span>
                  <span>{{ formatDateTime(record.updatedAt) }}</span>
                </div>
              </div>
              <div class="download-history-side">
                <div class="status-pill">{{ downloadStatusLabel(record.status) }}</div>
                <div v-if="record.status === 'preparing' || record.status === 'downloading'" class="download-progress-row">
                  <div class="download-progress-bar">
                    <div class="download-progress-fill" :style="{ width: `${Math.max(4, Math.min(100, record.progress || 0))}%` }"></div>
                  </div>
                  <span>{{ formatDownloadProgress(record.progress || 0) }}</span>
                </div>
                <div v-if="record.savedPath" class="settings-effective">{{ record.savedPath }}</div>
                <div v-else-if="record.errorMessage" class="settings-effective">{{ record.errorMessage }}</div>
                <button v-if="record.savedPath" class="btn btn-ghost ripple-target" @click="$emit('open-download-location', record.savedPath)">
                  {{ downloadOpenFolderLabel }}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="settings-footer">
        <button class="btn btn-ghost ripple-target" @click="$emit('close')">{{ cancelLabel }}</button>
        <button class="btn ripple-target" @click="$emit('save')">{{ saveLabel }}</button>
      </div>
    </div>
  </div>
</template>
