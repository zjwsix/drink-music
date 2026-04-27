import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import type { PlayContextType, PlayMode } from "../types/music";
import type { ControlSettings, PlayerSnapshot } from "../types/systemControl";
import { emitTelemetry } from "../utils/telemetry";

interface UseAppLifecycleOptions {
  language: Ref<"zh" | "en">;
  activeTab: Ref<PlayContextType>;
  selectedPlaylistId: Ref<string>;
  controlSettings: Ref<ControlSettings>;
  volume: Ref<number>;
  muted: Ref<boolean>;
  playMode: Ref<PlayMode>;
  currentTrackUid: Ref<string | undefined>;
  playContext: { type: PlayContextType; index: number; playlistId: string | null };
  t: (key: string) => string;
  loadPreferences: () => void;
  loadCollections: () => void;
  loadDownloadHistory: () => void;
  loadStorageDefaults: () => Promise<void>;
  setIdleStatus: () => void;
  setPlayerIdleStatus: () => void;
  syncAudioPreferences: (volume: number, muted: boolean) => void;
  registerShortcuts: () => void;
  unregisterShortcuts: () => void;
  registerBridge: () => Promise<() => void>;
  setupParticles: () => void;
  setupRipple: () => void;
  syncControlSettings: (settings: ControlSettings) => Promise<void>;
  syncPlayerSnapshot: (snapshot: PlayerSnapshot) => Promise<void>;
  buildPlayerSnapshot: () => PlayerSnapshot;
  updateRecord: (id: string, patch: { status?: "preparing" | "downloading" | "success" | "failed"; progress?: number; errorMessage?: string | null }) => void;
  restorePlaybackSession: () => Promise<void>;
  persistPlaybackSession: (force?: boolean) => void;
  clearToastTimer: () => void;
}

export function useAppLifecycle(options: UseAppLifecycleOptions) {
  const {
    language,
    activeTab,
    selectedPlaylistId,
    controlSettings,
    volume,
    muted,
    playMode,
    currentTrackUid,
    playContext,
    t,
    loadPreferences,
    loadCollections,
    loadDownloadHistory,
    loadStorageDefaults,
    setIdleStatus,
    setPlayerIdleStatus,
    syncAudioPreferences,
    registerShortcuts,
    unregisterShortcuts,
    registerBridge,
    setupParticles,
    setupRipple,
    syncControlSettings,
    syncPlayerSnapshot,
    buildPlayerSnapshot,
    updateRecord,
    restorePlaybackSession,
    persistPlaybackSession,
    clearToastTimer,
  } = options;

  let unregisterSystemBridge: (() => void) | null = null;
  let unlistenDownloadProgress: UnlistenFn | null = null;

  function onVisibilityChange() {
    emitTelemetry("app_visibility_change", { hidden: document.hidden });
  }

  function onBeforeUnload() {
    persistPlaybackSession(true);
  }

  onMounted(() => {
    loadPreferences();
    loadCollections();
    loadDownloadHistory();
    void loadStorageDefaults();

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
    void listen<{ downloadId: string; downloadedBytes: number; totalBytes: number | null; progress: number }>(
      "download://progress",
      (event) => {
        updateRecord(event.payload.downloadId, {
          status: "downloading",
          progress: event.payload.totalBytes ? event.payload.progress : 0,
          errorMessage: null,
        });
      },
    ).then((unlisten) => {
      unlistenDownloadProgress = unlisten;
    });

    void restorePlaybackSession();
  });

  onBeforeUnmount(() => {
    persistPlaybackSession(true);
    unregisterShortcuts();
    if (unregisterSystemBridge) unregisterSystemBridge();
    if (unlistenDownloadProgress) unlistenDownloadProgress();
    clearToastTimer();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("beforeunload", onBeforeUnload);
  });

  watch(
    () => [currentTrackUid.value, playContext.type, playContext.index, playContext.playlistId, playMode.value, volume.value, muted.value],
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

  watch(selectedPlaylistId, (next) => {
    if (activeTab.value === "playlist") playContext.playlistId = next || null;
  });

  watch(language, () => {
    document.title = t("appTitle");
  });
}
