export const STORE_CHANGED_EVENT = "drink-music-store-changed";

export function emitStoreChanged() {
  window.dispatchEvent(new Event(STORE_CHANGED_EVENT));
}
