/**
 * 系统控制类型模块：定义托盘、快捷键和媒体会话桥接所需的共享类型。
 */

export type PlayerControlAction = "play_pause" | "next" | "prev" | "mute" | "show_window" | "quit";

export type ControlActionSource = "tray" | "shortcut" | "media_key" | "frontend";

export type CloseBehavior = "minimize_to_tray" | "exit_app";

export interface ShortcutBindings {
  playPause: string;
  next: string;
  prev: string;
  mute: string;
}

export interface ControlSettings {
  backgroundPlayEnabled: boolean;
  closeBehavior: CloseBehavior;
  globalShortcutEnabled: boolean;
  shortcutBindings: ShortcutBindings;
}

export interface PlayerSnapshot {
  trackUid: string | null;
  title: string;
  artist: string;
  cover: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface PlayerControlEventPayload {
  action: PlayerControlAction;
  source: ControlActionSource;
  triggerTs: number;
}

export interface PlayerControlResultPayload {
  action: PlayerControlAction;
  source: ControlActionSource;
  success: boolean;
  reason?: string;
  actionTriggerTs: number;
  actionDoneTs: number;
}

export const DEFAULT_SHORTCUT_BINDINGS: ShortcutBindings = {
  playPause: "CTRL+ALT+P",
  next: "CTRL+ALT+RIGHT",
  prev: "CTRL+ALT+LEFT",
  mute: "CTRL+ALT+M",
};

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  backgroundPlayEnabled: true,
  closeBehavior: "minimize_to_tray",
  globalShortcutEnabled: true,
  shortcutBindings: DEFAULT_SHORTCUT_BINDINGS,
};
