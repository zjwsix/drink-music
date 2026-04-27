<script setup lang="ts">
defineProps<{
  visible: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  playlistName: string;
}>();

const emit = defineEmits<{
  (event: "close"): void;
  (event: "confirm"): void;
  (event: "update:playlist-name", value: string): void;
}>();

function onInput(event: Event) {
  emit("update:playlist-name", (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div v-if="visible" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal ripple-target">
      <div class="modal-header">
        <div class="modal-title-wrap">{{ title }}</div>
        <button class="modal-close-btn" @click="$emit('close')">x</button>
      </div>
      <p class="modal-desc">{{ description }}</p>
      <input :value="playlistName" placeholder="playlist name" @input="onInput" @keydown.enter="$emit('confirm')" />
      <div class="modal-actions">
        <button class="btn btn-ghost ripple-target" @click="$emit('close')">{{ cancelLabel }}</button>
        <button class="btn btn-secondary ripple-target" @click="$emit('confirm')">{{ confirmLabel }}</button>
      </div>
    </div>
  </div>
</template>
