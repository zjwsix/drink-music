<script setup lang="ts">
import headerIconUrl from "../../src-tauri/icons/64x64.png";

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
        <img class="logo-image" :src="headerIconUrl" alt="" aria-hidden="true" />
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
