/**
 * 系统控制设置模块：封装可控性版设置读写，提供更清晰的更新接口。
 */
import type { Ref } from "vue";
import type { CloseBehavior, ControlSettings, ShortcutBindings } from "../types/systemControl";

interface UseControlSettingsOptions {
  controlSettings: Ref<ControlSettings>;
  persistPreferences: () => void;
}

export function useControlSettings(options: UseControlSettingsOptions) {
  const { controlSettings, persistPreferences } = options;

  function setBackgroundPlayEnabled(enabled: boolean) {
    controlSettings.value = { ...controlSettings.value, backgroundPlayEnabled: enabled };
    persistPreferences();
  }

  function setCloseBehavior(behavior: CloseBehavior) {
    controlSettings.value = { ...controlSettings.value, closeBehavior: behavior };
    persistPreferences();
  }

  function setGlobalShortcutEnabled(enabled: boolean) {
    controlSettings.value = { ...controlSettings.value, globalShortcutEnabled: enabled };
    persistPreferences();
  }

  function updateShortcutBindings(bindings: Partial<ShortcutBindings>) {
    controlSettings.value = {
      ...controlSettings.value,
      shortcutBindings: {
        ...controlSettings.value.shortcutBindings,
        ...bindings,
      },
    };
    persistPreferences();
  }

  return {
    setBackgroundPlayEnabled,
    setCloseBehavior,
    setGlobalShortcutEnabled,
    updateShortcutBindings,
  };
}
