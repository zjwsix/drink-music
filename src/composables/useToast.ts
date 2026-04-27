/**
 * 提示模块：统一管理 toast 的文本、可见性和定时关闭。
 */
import { ref } from "vue";

export function useToast() {
  const toastVisible = ref(false);
  const toastText = ref("");
  let timer: ReturnType<typeof setTimeout> | null = null;

  function showToast(message: string) {
    toastText.value = message;
    toastVisible.value = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      toastVisible.value = false;
    }, 1800);
  }

  function clearToastTimer() {
    if (timer) clearTimeout(timer);
  }

  return {
    toastVisible,
    toastText,
    showToast,
    clearToastTimer,
  };
}
