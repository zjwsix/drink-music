/**
 * 系统控制桥接模块：负责 Tauri 系统事件与前端播放器动作之间的双向同步。
 */
import { listen, emit } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { UnlistenFn } from "@tauri-apps/api/event";
import type {
  ControlSettings,
  PlayerControlAction,
  PlayerControlEventPayload,
  PlayerControlResultPayload,
  PlayerSnapshot,
} from "../types/systemControl";
import { emitTelemetry } from "../utils/telemetry";

interface UseSystemControlBridgeOptions {
  dispatchPlayerControl: (action: PlayerControlAction, source: PlayerControlEventPayload["source"]) => Promise<void>;
  onShortcutConflict?: (payload: ShortcutConflictPayload) => void;
}

interface ShortcutConflictPayload {
  action: PlayerControlAction;
  combo: string;
  reason: string;
}

function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function useSystemControlBridge(options: UseSystemControlBridgeOptions) {
  const { dispatchPlayerControl, onShortcutConflict } = options;

  async function syncControlSettings(settings: ControlSettings) {
    if (!isTauriRuntime()) return;
    try {
      await invoke("sync_control_settings", { settings });
    } catch (error) {
      emitTelemetry("control_action_fail", {
        action: "sync_control_settings",
        source: "frontend",
        message: String((error as Error)?.message || error),
      });
    }
  }

  async function syncPlayerSnapshot(snapshot: PlayerSnapshot) {
    if (!isTauriRuntime()) {
      // Web fallback: try MediaSession metadata when running without Tauri.
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: snapshot.title,
          artist: snapshot.artist,
          artwork: snapshot.cover ? [{ src: snapshot.cover, sizes: "512x512", type: "image/png" }] : [],
        });
        navigator.mediaSession.playbackState = snapshot.isPlaying ? "playing" : "paused";
      }
      return;
    }

    try {
      await invoke("sync_player_snapshot", { snapshot });
    } catch (error) {
      emitTelemetry("control_action_fail", {
        action: "sync_player_snapshot",
        source: "frontend",
        message: String((error as Error)?.message || error),
      });
    }
  }

  async function registerBridge() {
    if (!isTauriRuntime()) {
      if ("mediaSession" in navigator) {
        navigator.mediaSession.setActionHandler("play", async () => dispatchPlayerControl("play_pause", "media_key"));
        navigator.mediaSession.setActionHandler("pause", async () => dispatchPlayerControl("play_pause", "media_key"));
        navigator.mediaSession.setActionHandler("nexttrack", async () => dispatchPlayerControl("next", "media_key"));
        navigator.mediaSession.setActionHandler("previoustrack", async () => dispatchPlayerControl("prev", "media_key"));
      }
      return () => {};
    }

    const unlistenAction: UnlistenFn = await listen<PlayerControlEventPayload>("player-control:action", async (event) => {
      const payload = event.payload;
      if (!payload?.action) return;

      const doneAt = Date.now();
      let success = true;
      let reason: string | undefined;

      try {
        await dispatchPlayerControl(payload.action, payload.source);
      } catch (error) {
        success = false;
        reason = String((error as Error)?.message || error);
        emitTelemetry("control_action_fail", {
          action: payload.action,
          source: payload.source,
          message: reason,
        });
      }

      const result: PlayerControlResultPayload = {
        action: payload.action,
        source: payload.source,
        success,
        reason,
        actionTriggerTs: payload.triggerTs || doneAt,
        actionDoneTs: Date.now(),
      };

      try {
        await emit("player-control:result", result);
      } catch {
        // Ignore event bus emit failures; telemetry already recorded on action execution path.
      }

      emitTelemetry("control_action_result", {
        action: payload.action,
        source: payload.source,
        success,
        latencyMs: result.actionDoneTs - result.actionTriggerTs,
      });
    });

    const unlistenConflict: UnlistenFn = await listen<ShortcutConflictPayload>(
      "player-control:shortcut-conflict",
      async (event) => {
        const payload = event.payload;
        emitTelemetry("shortcut_conflict", {
          action: payload.action,
          combo: payload.combo,
          reason: payload.reason,
        });
        onShortcutConflict?.(payload);
      },
    );

    return () => {
      unlistenAction();
      unlistenConflict();
    };
  }

  return {
    registerBridge,
    syncControlSettings,
    syncPlayerSnapshot,
  };
}
