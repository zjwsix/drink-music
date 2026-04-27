<script setup lang="ts">
defineProps<{
  title: string;
  shortcutHint: string;
  settingsLabel: string;
}>();

defineEmits<{
  (event: "open-settings"): void;
  (event: "open-shortcuts"): void;
}>();
</script>

<template>
  <header class="ripple-target">
    <div class="logo-area">
      <div class="logo-dot" aria-label="Drink Music">
        <svg class="icon-svg logo-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 4v11.5a2.75 2.75 0 1 1-1.5-2.46V6.2l9-2.2v9.5a2.75 2.75 0 1 1-1.5-2.46V5.92L9 7.35z" />
        </svg>
      </div>
      <div class="title-text"><h1>{{ title }}</h1></div>
    </div>
    <div class="header-controls">
      <div class="shortcut-hint">{{ shortcutHint }}</div>
      <button class="header-action-btn ripple-target" @click="$emit('open-settings')">{{ settingsLabel }}</button>
      <button class="shortcut-toggle-btn ripple-target" @click="$emit('open-shortcuts')">KB</button>
    </div>
  </header>
</template>
