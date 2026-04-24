/**
 * 快捷键模块：统一处理全局键盘快捷键，减少 App 内事件判断分支。
 */
import type { Ref } from "vue";

interface UseKeyboardShortcutsOptions {
  playlistModalVisible: Ref<boolean>;
  shortcutModalVisible: Ref<boolean>;
  audioRef: Ref<HTMLAudioElement | null>;
  volume: Ref<number>;
  muted: Ref<boolean>;
  searchInputRef: Ref<HTMLInputElement | null>;
  persistPreferences: () => void;
  togglePlayPause: () => Promise<void>;
  playNext: (direction: "prev" | "next") => Promise<void>;
  toggleFavoriteCurrent: () => void;
  toggleLyricsAlt: () => void;
}

export function useKeyboardShortcuts({
  playlistModalVisible,
  shortcutModalVisible,
  audioRef,
  volume,
  muted,
  searchInputRef,
  persistPreferences,
  togglePlayPause,
  playNext,
  toggleFavoriteCurrent,
  toggleLyricsAlt,
}: UseKeyboardShortcutsOptions) {
  async function onGlobalKeydown(event: KeyboardEvent) {
    const target = document.activeElement as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase() || "";
    const typing = tag === "input" || tag === "textarea" || target?.isContentEditable;
    const modalOpen = playlistModalVisible.value || shortcutModalVisible.value;

    if (event.key === "Escape") {
      playlistModalVisible.value = false;
      shortcutModalVisible.value = false;
      return;
    }
    if (modalOpen) return;

    if (event.code === "Space" && !typing) {
      event.preventDefault();
      await togglePlayPause();
    }
    if (event.key === "ArrowRight" && !typing && audioRef.value) audioRef.value.currentTime += 5;
    if (event.key === "ArrowLeft" && !typing && audioRef.value) {
      audioRef.value.currentTime = Math.max(0, audioRef.value.currentTime - 5);
    }
    if (event.key === "ArrowUp" && !typing && audioRef.value) {
      audioRef.value.volume = Math.min(1, (audioRef.value.volume || 0) + 0.05);
      volume.value = audioRef.value.volume;
      persistPreferences();
    }
    if (event.key === "ArrowDown" && !typing && audioRef.value) {
      audioRef.value.volume = Math.max(0, (audioRef.value.volume || 0) - 0.05);
      volume.value = audioRef.value.volume;
      persistPreferences();
    }
    if ((event.key === "n" || event.key === "N") && !typing) await playNext("next");
    if ((event.key === "p" || event.key === "P") && !typing) await playNext("prev");
    if ((event.key === "f" || event.key === "F") && !typing) toggleFavoriteCurrent();
    if ((event.key === "l" || event.key === "L") && !typing) toggleLyricsAlt();
    if ((event.key === "m" || event.key === "M") && !typing && audioRef.value) {
      muted.value = !muted.value;
      audioRef.value.muted = muted.value;
      persistPreferences();
    }
    if (event.key === "/" && !typing) {
      event.preventDefault();
      searchInputRef.value?.focus();
      searchInputRef.value?.select();
    }
  }

  function register() {
    document.addEventListener("keydown", onGlobalKeydown);
  }

  function unregister() {
    document.removeEventListener("keydown", onGlobalKeydown);
  }

  return {
    register,
    unregister,
  };
}
