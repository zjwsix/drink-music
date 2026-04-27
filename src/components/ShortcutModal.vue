<script setup lang="ts">
import type { ControlSettings } from "../types/systemControl";

defineProps<{
  visible: boolean;
  title: string;
  description: string;
  settingsTitle: string;
  backgroundPlayLabel: string;
  globalShortcutLabel: string;
  closeBehaviorLabel: string;
  closeBehaviorMinimizeLabel: string;
  closeBehaviorExitLabel: string;
  shortcutBindingsLabel: string;
  mediaSessionStateLabel: string;
  mediaSessionReady: boolean;
  controlSettings: ControlSettings;
}>();

const emit = defineEmits<{
  (event: "close"): void;
  (event: "set-background-play", value: boolean): void;
  (event: "set-global-shortcut", value: boolean): void;
  (event: "set-close-behavior", value: "minimize_to_tray" | "exit_app"): void;
  (event: "set-shortcut-binding", action: "playPause" | "next" | "prev" | "mute", value: string): void;
}>();

function onCheckbox(event: Event, key: "set-background-play" | "set-global-shortcut") {
  emit(key, (event.target as HTMLInputElement).checked);
}

function onCloseBehaviorChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (value === "minimize_to_tray" || value === "exit_app") {
    emit("set-close-behavior", value);
  }
}

function onShortcutBindingChange(action: "playPause" | "next" | "prev" | "mute", event: Event) {
  const value = (event.target as HTMLInputElement).value.trim().toUpperCase();
  if (value) emit("set-shortcut-binding", action, value);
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
      <div class="settings-panel">
        <div class="settings-title">{{ settingsTitle }}</div>
        <label class="settings-row">
          <span>{{ backgroundPlayLabel }}</span>
          <input type="checkbox" :checked="controlSettings.backgroundPlayEnabled" @change="onCheckbox($event, 'set-background-play')" />
        </label>
        <label class="settings-row">
          <span>{{ globalShortcutLabel }}</span>
          <input type="checkbox" :checked="controlSettings.globalShortcutEnabled" @change="onCheckbox($event, 'set-global-shortcut')" />
        </label>
        <label class="settings-row">
          <span>{{ closeBehaviorLabel }}</span>
          <select :value="controlSettings.closeBehavior" @change="onCloseBehaviorChange">
            <option value="minimize_to_tray">{{ closeBehaviorMinimizeLabel }}</option>
            <option value="exit_app">{{ closeBehaviorExitLabel }}</option>
          </select>
        </label>
        <div class="settings-shortcut">
          <span>{{ shortcutBindingsLabel }}</span>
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
          <span>{{ mediaSessionStateLabel }}</span>
          <span>{{ mediaSessionReady ? "ON" : "OFF" }}</span>
        </div>
      </div>
      <div class="shortcut-grid">
        <div class="shortcut-card">Space play/pause</div>
        <div class="shortcut-card">Arrow left/right seek</div>
        <div class="shortcut-card">Arrow up/down volume</div>
        <div class="shortcut-card">N/P next/prev</div>
        <div class="shortcut-card">F favorite</div>
        <div class="shortcut-card">M mute</div>
        <div class="shortcut-card">L lyric fx</div>
        <div class="shortcut-card">/ focus search</div>
      </div>
    </div>
  </div>
</template>
