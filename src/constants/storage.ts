/**
 * 存储键模块：统一定义 localStorage 的键名，避免硬编码字符串分散。
 */
export const LS = {
  lang: "drinkmusic.lang",
  favorites: "drinkmusic.favorites",
  playlists: "drinkmusic.playlists",
  playMode: "drinkmusic.playMode",
  volume: "drinkmusic.volume",
  muted: "drinkmusic.muted",
  playbackSession: "drinkmusic.playbackSession",
  controlSettings: "drinkmusic.controlSettings",
  shortcutBindings: "drinkmusic.shortcutBindings",
  downloadDir: "drinkmusic.downloadDir",
  cacheDir: "drinkmusic.cacheDir",
  cacheLimitMB: "drinkmusic.cacheLimitMB",
  downloadHistory: "drinkmusic.downloadHistory",
} as const;
