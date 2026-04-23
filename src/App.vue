<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";

type Source = "migu" | "netease" | "qq" | "kuwo";
type PlayMode = "list" | "single" | "shuffle";
type PlayContextType = "results" | "favorites" | "playlist";
type Lang = "zh" | "en";

interface Track {
  uid: string;
  source: Source;
  displayIndex: number;
  keyword: string;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  audioUrl: string | null;
  lrc: string | null;
  lrcUrl: string | null;
  detailsLoaded: boolean;
  quality: string | null;
  qualityLabel: string | null;
  songid?: string;
  qqId?: string;
  songMid?: string;
  qqSearchKey?: string;
  qqIndex?: number;
  qqQualityText?: string | null;
  pay?: string | null;
  requestNum?: number;
  pageUrl?: string | null;
}

interface Playlist {
  id: string;
  name: string;
  tracks: Track[];
}

interface LyricLine {
  time: number;
  text: string;
}

const translations = {
  zh: {
    appTitle: "皮卡丘的音乐站",
    authorLabel: "作者：Zhenchao Jin + GPT",
    shortcutHint: "快捷键：Space 播放/暂停 · ←/→ 跳转 · ↑/↓ 音量 · N/P 切歌 · F 收藏 · L 歌词特效",
    shortcutPanelTitle: "快捷键说明",
    shortcutPanelDesc: "使用键盘可以更方便地控制播放器：",
    shortcutPlayPause: "播放 / 暂停",
    shortcutSeek: "快退 / 快进 5 秒",
    shortcutVolume: "音量加 / 减",
    shortcutPrevNext: "上一首 / 下一首",
    shortcutFav: "收藏 / 取消收藏",
    shortcutLyricsFX: "切换歌词炫酷效果",
    shortcutMute: "静音 / 取消静音",
    shortcutFocusSearch: "聚焦搜索框",
    shortcutCloseModal: "提示：按 Esc 可以关闭弹窗。",
    searchTitle: "歌曲搜索",
    searchSubtitle: "支持咪咕 / 网易云 / QQ / 酷我",
    searchButton: "搜索",
    perSourceCount: "每个源加载",
    perSourceCountTail: "条",
    loadMore: "加载更多",
    searchStatusIdle: "尚未搜索，试试输入“林俊杰”",
    searchStatusSearching: "正在搜索中...",
    searchStatusDone: "搜索完成。",
    searchStatusNoSource: "请至少选择一个音乐源。",
    playerTitle: "正在播放",
    playerSubtitle: "歌词动态高亮",
    playerStatusIdle: "空闲",
    playerStatusLoading: "加载音源中...",
    playerStatusPlaying: "播放中",
    playerStatusPaused: "已暂停",
    lyricsEmpty: "暂无歌词，试着播放一首支持歌词的歌曲。",
    playlistTitle: "播放列表",
    tabResults: "搜索结果",
    tabFavorites: "我的收藏",
    tabCustomLists: "自建歌单",
    playlistInfoResults: "搜索结果列表",
    playlistInfoFavorites: "收藏列表",
    playlistInfoPlaylist: "歌单",
    newPlaylist: "新建歌单",
    toastAddedFavorite: "已添加到收藏",
    toastRemovedFavorite: "已从收藏移除",
    toastAddedToPlaylist: "已添加到歌单",
    toastAlreadyInList: "该歌曲已在当前歌单里",
    toastNoMore: "已经没有更多搜索结果",
    toastNeedKeyword: "请先输入搜索关键词。",
    toastSearchError: "搜索发生错误，请稍后重试。",
    toastPlayError: "播放失败，请稍后再试。",
    toastLyricStyleSwitched: "已切换歌词效果。",
    toastDownloadNotReady: "当前歌曲还未加载完成。",
    toastPlaylistCreated: "歌单创建成功。",
    toastPlaylistEmpty: "当前列表为空。",
    toastPlaymodeList: "播放模式：列表循环",
    toastPlaymodeSingle: "播放模式：单曲循环",
    toastPlaymodeShuffle: "播放模式：随机播放",
    toastNeedPlaylistSelected: "请先选择一个歌单。",
    toastNoCurrentTrack: "当前没有正在播放的歌曲。",
    sourceMigu: "咪咕",
    sourceNetease: "网易云",
    sourceQQ: "QQ 音乐",
    sourceKuwo: "酷我",
    modalNewPlaylistTitle: "新建歌单",
    modalNewPlaylistDesc: "给你的歌单取一个名字吧",
    modalConfirm: "确定",
    modalCancel: "取消",
  },
  en: {
    appTitle: "Pikachu Music Station",
    authorLabel: "Author: Zhenchao Jin + GPT",
    shortcutHint: "Shortcuts: Space Play/Pause · ←/→ Seek · ↑/↓ Volume · N/P Track · F Fav · L Lyrics FX",
    shortcutPanelTitle: "Keyboard Shortcuts",
    shortcutPanelDesc: "Control the player with keyboard:",
    shortcutPlayPause: "Play / Pause",
    shortcutSeek: "Seek backward / forward 5s",
    shortcutVolume: "Volume up / down",
    shortcutPrevNext: "Previous / Next track",
    shortcutFav: "Favorite / unfavorite current track",
    shortcutLyricsFX: "Toggle lyrics FX",
    shortcutMute: "Mute / unmute",
    shortcutFocusSearch: "Focus search box",
    shortcutCloseModal: "Tip: press Esc to close dialogs.",
    searchTitle: "Search",
    searchSubtitle: "Supports Migu / Netease / QQ / Kuwo",
    searchButton: "Search",
    perSourceCount: "Per source",
    perSourceCountTail: "items",
    loadMore: "Load more",
    searchStatusIdle: "No search yet. Try typing \"JJ Lin\".",
    searchStatusSearching: "Searching...",
    searchStatusDone: "Search completed.",
    searchStatusNoSource: "Please select at least one source.",
    playerTitle: "Now Playing",
    playerSubtitle: "Dynamic lyric highlight",
    playerStatusIdle: "Idle",
    playerStatusLoading: "Loading audio...",
    playerStatusPlaying: "Playing",
    playerStatusPaused: "Paused",
    lyricsEmpty: "No lyrics yet.",
    playlistTitle: "Playlists",
    tabResults: "Results",
    tabFavorites: "Favorites",
    tabCustomLists: "Playlists",
    playlistInfoResults: "Search Results",
    playlistInfoFavorites: "Favorites",
    playlistInfoPlaylist: "Playlist",
    newPlaylist: "Create",
    toastAddedFavorite: "Added to favorites",
    toastRemovedFavorite: "Removed from favorites",
    toastAddedToPlaylist: "Added to playlist",
    toastAlreadyInList: "Already in this playlist",
    toastNoMore: "No more results",
    toastNeedKeyword: "Please input keyword first.",
    toastSearchError: "Search failed.",
    toastPlayError: "Playback failed.",
    toastLyricStyleSwitched: "Lyrics FX toggled.",
    toastDownloadNotReady: "Track not ready yet.",
    toastPlaylistCreated: "Playlist created.",
    toastPlaylistEmpty: "List is empty.",
    toastPlaymodeList: "Play mode: list loop",
    toastPlaymodeSingle: "Play mode: single loop",
    toastPlaymodeShuffle: "Play mode: shuffle",
    toastNeedPlaylistSelected: "Please select a playlist.",
    toastNoCurrentTrack: "No current track.",
    sourceMigu: "Migu",
    sourceNetease: "Netease",
    sourceQQ: "QQ Music",
    sourceKuwo: "Kuwo",
    modalNewPlaylistTitle: "Create Playlist",
    modalNewPlaylistDesc: "Name your playlist",
    modalConfirm: "Confirm",
    modalCancel: "Cancel",
  },
} as const;

const audioRef = ref<HTMLAudioElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const lyricsContainerRef = ref<HTMLDivElement | null>(null);
const miniListRef = ref<HTMLDivElement | null>(null);
const playlistMainRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

const language = ref<Lang>("zh");
const enabledSources = reactive<Record<Source, boolean>>({
  migu: true,
  netease: true,
  qq: true,
  kuwo: true,
});

const perSourceLimit = ref(10);
const perSourceCurrentLimit = reactive<Record<Source, number>>({
  migu: 10,
  netease: 10,
  qq: 10,
  kuwo: 10,
});
const perSourcePage = reactive<Record<Source, number>>({
  migu: 1,
  netease: 1,
  qq: 1,
  kuwo: 1,
});

const searchKeyword = ref("");
const searchResults = ref<Track[]>([]);
const trackMap = new Map<string, Track>();
const favorites = ref<Track[]>([]);
const playlists = ref<Playlist[]>([]);
const currentTrack = ref<Track | null>(null);
const playContext = reactive<{ type: PlayContextType; index: number; playlistId: string | null }>({
  type: "results",
  index: -1,
  playlistId: null,
});
const playMode = ref<PlayMode>("list");
const isPlaying = ref(false);
const lyricLines = ref<LyricLine[]>([]);
const currentLyricIndex = ref(-1);
const searchInProgress = ref(false);
const noMoreResults = ref(false);
const lyricsAlt = ref(false);
const muted = ref(false);
const searchStatus = ref("");
const activeTab = ref<PlayContextType>("results");
const selectedPlaylistId = ref("");
const playlistNameInput = ref("");

const playerStatus = ref("");
const currentTimeText = ref("00:00");
const totalTimeText = ref("00:00");
const progressRatio = ref(0);
const volume = ref(0.8);
let audioLevel = 0;

const shortcutModalVisible = ref(false);
const playlistModalVisible = ref(false);
const toastText = ref("");
const toastVisible = ref(false);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let particlesRaf = 0;

const t = (k: keyof (typeof translations)["zh"]) => {
  const l = language.value;
  return translations[l][k] ?? translations.zh[k] ?? k;
};

const searchPlaceholder = computed(() =>
  language.value === "zh" ? "输入歌名 / 歌手，回车搜索" : "Type song / artist and press Enter",
);
const playlistNamePlaceholder = computed(() =>
  language.value === "zh" ? "例如：通勤歌单 / 宝可梦歌单" : "e.g. Commute mix / Pokemon list",
);
const sourceKeyMap: Record<Source, keyof (typeof translations)["zh"]> = {
  migu: "sourceMigu",
  netease: "sourceNetease",
  qq: "sourceQQ",
  kuwo: "sourceKuwo",
};

const trackSourceLabel = computed(() => {
  if (!currentTrack.value) return "";
  return t(sourceKeyMap[currentTrack.value.source]);
});
const hasCurrentTrack = computed(() => !!currentTrack.value);
const currentTrackTitle = computed(() => currentTrack.value?.title ?? (language.value === "zh" ? "暂未选择歌曲" : "No track selected"));
const currentTrackArtist = computed(() => currentTrack.value?.artist ?? "");
const currentTrackCover = computed(() => currentTrack.value?.cover ?? "");
const currentTrackQuality = computed(() => currentTrack.value?.qualityLabel ?? "");
const favActive = computed(() => !!currentTrack.value && favorites.value.some((x) => x.uid === currentTrack.value!.uid));
const enabledSourceList = computed(() => (Object.keys(enabledSources) as Source[]).filter((k) => enabledSources[k]));
const currentPlaylist = computed(() => playlists.value.find((p) => p.id === selectedPlaylistId.value) ?? null);
const playlistInfoText = computed(() => {
  if (activeTab.value === "results") return t("playlistInfoResults");
  if (activeTab.value === "favorites") return t("playlistInfoFavorites");
  const base = t("playlistInfoPlaylist");
  return currentPlaylist.value ? `${base} · ${currentPlaylist.value.name}` : base;
});

const interleavedResults = computed(() => getInterleavedSearchList());
const activeList = computed(() => {
  if (activeTab.value === "results") return interleavedResults.value;
  if (activeTab.value === "favorites") return favorites.value;
  return currentPlaylist.value?.tracks ?? [];
});

const showToast = (msg: string) => {
  toastText.value = msg;
  toastVisible.value = true;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastVisible.value = false;
  }, 2000);
};

const formatTime = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const inferQualityFromUrl = (url: string | null) => {
  if (!url) return { tag: null, label: null };
  const base = url.split("?")[0].toLowerCase();
  const m = base.match(/\.([a-z0-9]+)$/);
  const ext = m ? m[1] : "";
  const losslessExts = ["flac", "wav", "ape", "alac", "aiff"];
  if (losslessExts.includes(ext)) return { tag: "lossless", label: "LOSSLESS" };
  return { tag: "320k", label: "320K" };
};

const getInterleavedSearchList = () => {
  const grouped: Record<Source, Track[]> = { migu: [], netease: [], qq: [], kuwo: [] };
  for (const tr of searchResults.value) grouped[tr.source].push(tr);
  for (const src of Object.keys(grouped) as Source[]) {
    grouped[src].sort((a, b) => (a.displayIndex || 0) - (b.displayIndex || 0));
  }
  const order: Source[] = ["migu", "netease", "qq", "kuwo"];
  const idx: Record<Source, number> = { migu: 0, netease: 0, qq: 0, kuwo: 0 };
  const out: Track[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const s of order) {
      if (idx[s] < grouped[s].length) {
        out.push(grouped[s][idx[s]]);
        idx[s] += 1;
        added = true;
      }
    }
  }
  return out;
};

const setLanguage = (lang: Lang) => {
  language.value = lang;
  localStorage.setItem("pikachu-music-lang", lang);
  document.title = t("appTitle");
};

const parseLRC = (txt: string | null) => {
  if (!txt) return [];
  const lines = txt.split(/\r?\n/);
  const reg = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/;
  const out: LyricLine[] = [];
  for (const line of lines) {
    const m = reg.exec(line);
    if (!m) continue;
    const min = parseInt(m[1], 10) || 0;
    const sec = parseInt(m[2], 10) || 0;
    const ms = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) : 0;
    const time = min * 60 + sec + ms / 1000;
    const text = line.replace(reg, "").trim();
    if (text) out.push({ time, text });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
};

const updateLyricHighlight = async (time: number) => {
  const lines = lyricLines.value;
  if (!lines.length) return;
  let idx = currentLyricIndex.value;
  if (
    idx < 0 ||
    idx >= lines.length ||
    time < lines[idx].time ||
    (idx + 1 < lines.length && time >= lines[idx + 1].time)
  ) {
    idx = lines.findIndex((l, i) => {
      const n = lines[i + 1];
      if (!n) return time >= l.time - 0.05;
      return time >= l.time - 0.05 && time < n.time - 0.05;
    });
  }
  if (idx < 0 || idx === currentLyricIndex.value) return;
  currentLyricIndex.value = idx;
  await nextTick();
  const box = lyricsContainerRef.value;
  const active = box?.querySelector<HTMLElement>(`.lyrics-line[data-index="${idx}"]`);
  if (box && active) {
    box.scrollTo({ top: active.offsetTop - box.clientHeight * 0.45, behavior: "smooth" });
  }
};

const searchMigu = async (kw: string, limit: number) => {
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(kw)}&n=&num=${encodeURIComponent(limit)}&type=json`;
  let added = 0;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    for (const it of json.data) {
      const n = it.n;
      const uid = `migu-${kw}-${n}-${it.title}-${it.singer}`;
      if (trackMap.has(uid)) continue;
      const track: Track = {
        uid,
        source: "migu",
        displayIndex: n || 0,
        keyword: kw,
        requestNum: limit,
        title: it.title || "",
        artist: it.singer || "",
        album: "",
        cover: null,
        audioUrl: null,
        lrc: null,
        lrcUrl: null,
        detailsLoaded: false,
        quality: null,
        qualityLabel: null,
      };
      trackMap.set(uid, track);
      searchResults.value.push(track);
      added += 1;
    }
  } catch (error) {
    console.error("migu search", error);
  }
  return added;
};

const searchNetease = async (kw: string, page: number, num: number) => {
  const url = `https://api.vkeys.cn/v2/music/netease?word=${encodeURIComponent(kw)}&page=${encodeURIComponent(page)}&num=${encodeURIComponent(num)}`;
  let added = 0;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    json.data.forEach((it: any, idx: number) => {
      const songId = String(it.id ?? "");
      const uid = `netease-${songId}`;
      if (!songId || trackMap.has(uid)) return;
      const track: Track = {
        uid,
        source: "netease",
        displayIndex: (Math.max(1, page) - 1) * Math.max(1, num) + (idx + 1),
        keyword: kw,
        songid: songId,
        title: it.song || "",
        artist: it.singer || "",
        album: it.album || "",
        cover: it.cover || null,
        audioUrl: null,
        lrc: null,
        lrcUrl: null,
        detailsLoaded: false,
        quality: null,
        qualityLabel: null,
      };
      trackMap.set(uid, track);
      searchResults.value.push(track);
      added += 1;
    });
  } catch (error) {
    console.error("netease search", error);
  }
  return added;
};

const searchQQ = async (kw: string, limit: number) => {
  const url = `https://tang.api.s01s.cn/music_open_api.php?msg=${encodeURIComponent(kw)}&type=json`;
  let added = 0;
  try {
    const res = await fetch(url);
    const json = await res.json();
    const data = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
    const list = data.slice(0, limit || data.length);
    list.forEach((it: any, idx: number) => {
      const mid = String(it.song_mid ?? "");
      if (!mid) return;
      const uid = `qq-${mid}`;
      if (trackMap.has(uid)) return;
      const track: Track = {
        uid,
        source: "qq",
        displayIndex: idx + 1,
        keyword: kw,
        qqSearchKey: kw,
        qqIndex: idx + 1,
        qqId: mid,
        songid: mid,
        songMid: mid,
        title: it.song_title || "",
        artist: it.singer_name || "",
        album: "",
        cover: null,
        audioUrl: null,
        lrc: null,
        lrcUrl: null,
        detailsLoaded: false,
        quality: null,
        qualityLabel: null,
        qqQualityText: it.pay || null,
        pay: it.pay || null,
      };
      trackMap.set(uid, track);
      searchResults.value.push(track);
      added += 1;
    });
  } catch (error) {
    console.error("qq search", error);
  }
  return added;
};

const searchKuwo = async (kw: string, limit: number) => {
  const url = `https://kw-api.cenguigui.cn/?name=${encodeURIComponent(kw)}&page=1&limit=${encodeURIComponent(limit)}`;
  let added = 0;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    json.data.forEach((it: any, idx: number) => {
      const rid = String(it.rid ?? "");
      if (!rid) return;
      const uid = `kuwo-${rid}`;
      if (trackMap.has(uid)) return;
      const track: Track = {
        uid,
        source: "kuwo",
        displayIndex: idx + 1,
        keyword: kw,
        songid: rid,
        title: it.name || "",
        artist: it.artist || "",
        album: it.album || "",
        cover: it.pic || null,
        audioUrl: null,
        lrc: null,
        lrcUrl: null,
        detailsLoaded: false,
        quality: null,
        qualityLabel: null,
      };
      trackMap.set(uid, track);
      searchResults.value.push(track);
      added += 1;
    });
  } catch (error) {
    console.error("kuwo search", error);
  }
  return added;
};

const searchAllSources = async (reset: boolean) => {
  if (!searchKeyword.value.trim()) {
    showToast(t("toastNeedKeyword"));
    return;
  }
  if (!enabledSourceList.value.length) {
    showToast(t("searchStatusNoSource"));
    return;
  }
  searchInProgress.value = true;
  searchStatus.value = t("searchStatusSearching");

  if (reset) {
    (Object.keys(perSourceCurrentLimit) as Source[]).forEach((k) => {
      perSourceCurrentLimit[k] = perSourceLimit.value;
    });
    (Object.keys(perSourcePage) as Source[]).forEach((k) => {
      perSourcePage[k] = 1;
    });
    searchResults.value = [];
    trackMap.clear();
    noMoreResults.value = false;
  }

  const kw = searchKeyword.value.trim();
  const tasks: Promise<number>[] = [];
  enabledSourceList.value.forEach((s) => {
    const limit = perSourceCurrentLimit[s] || perSourceLimit.value;
    if (s === "migu") tasks.push(searchMigu(kw, limit));
    if (s === "netease") tasks.push(searchNetease(kw, perSourcePage.netease || 1, perSourceLimit.value));
    if (s === "qq") tasks.push(searchQQ(kw, limit));
    if (s === "kuwo") tasks.push(searchKuwo(kw, limit));
  });

  let added = 0;
  try {
    const result = await Promise.all(tasks);
    added = result.reduce((a, b) => a + (b || 0), 0);
  } catch (error) {
    console.error(error);
    showToast(t("toastSearchError"));
  }

  searchInProgress.value = false;
  searchStatus.value = t("searchStatusDone");
  if (!currentTrack.value && interleavedResults.value.length) {
    await playFromList("results", 0);
  }
  if (!reset) {
    if (added === 0) {
      noMoreResults.value = true;
      showToast(t("toastNoMore"));
    } else {
      noMoreResults.value = false;
    }
  }
};

const fetchMiguDetails = async (track: Track) => {
  const num = track.requestNum || perSourceCurrentLimit.migu || perSourceLimit.value || 20;
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(track.keyword)}&n=${encodeURIComponent(track.displayIndex || 1)}&num=${encodeURIComponent(num)}&type=json`;
  const res = await fetch(url);
  const j = await res.json();
  if (j.code !== 200) throw new Error("migu detail failed");
  track.title = j.title || track.title;
  track.artist = j.singer || track.artist;
  track.cover = j.cover || track.cover;
  track.audioUrl = j.music_url || track.audioUrl;
  track.lrcUrl = j.lrc_url || track.lrcUrl;
  track.pageUrl = j.link || track.pageUrl || null;
  track.detailsLoaded = true;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
  if (track.lrcUrl && !track.lrc) {
    try {
      const r = await fetch(track.lrcUrl);
      track.lrc = await r.text();
    } catch (error) {
      console.warn("migu lrc", error);
    }
  }
};

const fetchNeteaseDetails = async (track: Track) => {
  if (!track.songid) return;
  const metingApi = `https://api.qijieya.cn/meting/?type=song&id=${encodeURIComponent(track.songid)}`;
  const res = await fetch(metingApi);
  const j = await res.json();
  if (!Array.isArray(j) || !j.length) throw new Error("netease meting empty");
  const d = j[0] || {};
  track.title = d.name || track.title;
  track.artist = d.artist || track.artist;
  track.audioUrl = d.url || track.audioUrl;
  track.cover = d.pic || track.cover;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;

  const lyricApi = `https://api.vkeys.cn/v2/music/netease/lyric?id=${encodeURIComponent(track.songid)}`;
  try {
    const lr = await fetch(lyricApi);
    const lj = await lr.json();
    if (lj && lj.code === 200 && lj.data) {
      track.lrc = lj.data.lrc || track.lrc || null;
      track.lrcUrl = track.lrcUrl || lyricApi;
    }
  } catch (error) {
    console.warn("netease lyric", error);
  }
  track.detailsLoaded = true;
};

const fetchQQDetails = async (track: Track) => {
  const msg = (track.qqSearchKey || track.keyword || `${track.title} ${track.artist}`).trim();
  const mid = (track.qqId || track.songMid || track.songid || "").trim();
  if (!mid) return;
  const url = `https://tang.api.s01s.cn/music_open_api.php?msg=${encodeURIComponent(msg)}&type=json&mid=${encodeURIComponent(mid)}`;
  const pickBestPlayUrl = (d: any) => {
    if (d.song_play_url_sq) return { url: d.song_play_url_sq, tag: "lossless", label: "LOSSLESS", text: `SQ ${d.kbps_sq || ""}`.trim() };
    if (d.song_play_url_pq) return { url: d.song_play_url_pq, tag: "lossless", label: "LOSSLESS", text: `PQ ${d.kbps_pq || ""}`.trim() };
    if (d.song_play_url_accom) return { url: d.song_play_url_accom, tag: "hq", label: "HQ", text: `ACCOM ${d.kbps_accom || ""}`.trim() };
    if (d.song_play_url_hq) return { url: d.song_play_url_hq, tag: "hq", label: "HQ", text: `HQ ${d.kbps_hq || ""}`.trim() };
    if (d.song_play_url_standard) return { url: d.song_play_url_standard, tag: "standard", label: "STD", text: `STD ${d.kbps_standard || ""}`.trim() };
    if (d.song_play_url_fq) return { url: d.song_play_url_fq, tag: "low", label: "LOW", text: `FQ ${d.kbps_fq || ""}`.trim() };
    if (d.song_play_url) return { url: d.song_play_url, tag: null, label: null, text: null };
    return { url: null, tag: null, label: null, text: null };
  };
  const res = await fetch(url);
  const d = await res.json();
  if (!d || typeof d !== "object" || !d.song_mid) throw new Error("qq detail invalid");
  track.title = d.song_title || d.song_name || track.title;
  track.artist = d.singer_name || track.artist;
  track.album = d.album_name || d.album_title || track.album || "";
  track.cover = d.album_pic || d.singer_pic || track.cover;
  track.pageUrl = d.song_h5_url || track.pageUrl || null;
  const best = pickBestPlayUrl(d);
  track.audioUrl = best.url || track.audioUrl;
  track.lrc = d.song_lyric || d.lyric || track.lrc;
  track.qqQualityText = best.text || (d.vip ? `VIP:${d.vip}` : null) || track.qqQualityText || null;
  if (best.tag && best.label) {
    track.quality = best.tag;
    track.qualityLabel = best.label;
  }
  const q = inferQualityFromUrl(track.audioUrl);
  if (q.label) {
    track.quality = q.tag;
    track.qualityLabel = q.label;
  }
  track.detailsLoaded = true;
};

const fetchKuwoDetails = async (track: Track) => {
  if (!track.songid) return;
  const api = `https://kw-api.cenguigui.cn/?id=${encodeURIComponent(track.songid)}&type=song&level=zp&format=json`;
  const res = await fetch(api);
  const j = await res.json();
  if (!j || j.code !== 200 || !j.data) throw new Error("kuwo detail failed");
  const d = j.data;
  track.title = d.name || track.title;
  track.artist = d.artist || track.artist;
  track.album = d.album || track.album;
  track.cover = d.pic || track.cover;
  track.audioUrl = d.url || track.audioUrl;
  track.lrc = d.lyric || track.lrc || null;
  track.lrcUrl = null;
  track.detailsLoaded = true;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
};

const ensureTrackDetails = async (track: Track) => {
  if (track.detailsLoaded && track.audioUrl && (track.lrc || !track.lrcUrl)) return;
  playerStatus.value = t("playerStatusLoading");
  if (track.source === "migu") await fetchMiguDetails(track);
  else if (track.source === "netease") await fetchNeteaseDetails(track);
  else if (track.source === "kuwo") await fetchKuwoDetails(track);
  else await fetchQQDetails(track);
};

const playTrack = async (track: Track, context?: { type: PlayContextType; index: number; playlistId: string | null }) => {
  currentTrack.value = track;
  if (context) {
    playContext.type = context.type;
    playContext.index = context.index;
    playContext.playlistId = context.playlistId;
  }
  playerStatus.value = t("playerStatusLoading");
  lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
  currentLyricIndex.value = -1;

  try {
    await ensureTrackDetails(track);
    lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
    currentLyricIndex.value = -1;
    if (!track.audioUrl || !audioRef.value) {
      playerStatus.value = t("playerStatusIdle");
      showToast(t("toastPlayError"));
      return;
    }
    audioRef.value.src = track.audioUrl;
    await audioRef.value.play();
    playerStatus.value = t("playerStatusPlaying");
  } catch (error) {
    console.error("play failed", error);
    playerStatus.value = t("playerStatusIdle");
    showToast(t("toastPlayError"));
  }
};

const playFromList = async (type: PlayContextType, index: number, playlistId?: string) => {
  let list: Track[] = [];
  if (type === "results") list = interleavedResults.value;
  else if (type === "favorites") list = favorites.value;
  else {
    const pl = playlists.value.find((p) => p.id === (playlistId || selectedPlaylistId.value));
    list = pl ? pl.tracks : [];
  }
  if (!list.length) {
    if (type !== "results") showToast(t("toastPlaylistEmpty"));
    return;
  }
  if (index < 0) index = list.length - 1;
  if (index >= list.length) index = 0;
  const plId = type === "playlist" ? (playlistId || selectedPlaylistId.value || null) : null;
  playContext.type = type;
  playContext.index = index;
  playContext.playlistId = plId;
  await playTrack(list[index], { type, index, playlistId: plId });
};

const playNext = async (direction: "prev" | "next") => {
  const list =
    playContext.type === "results"
      ? interleavedResults.value
      : playContext.type === "favorites"
        ? favorites.value
        : playlists.value.find((p) => p.id === playContext.playlistId)?.tracks || [];

  if (!list.length) return;
  let idx = playContext.index;
  if (idx < 0 || idx >= list.length) idx = 0;

  if (playMode.value === "single") {
    if (audioRef.value) {
      audioRef.value.currentTime = 0;
      await audioRef.value.play().catch(() => undefined);
    }
    return;
  }
  if (playMode.value === "shuffle") {
    if (list.length === 1) idx = 0;
    else {
      let newIdx = idx;
      while (newIdx === idx) newIdx = Math.floor(Math.random() * list.length);
      idx = newIdx;
    }
  } else {
    idx = (idx + (direction === "prev" ? -1 : 1) + list.length) % list.length;
  }
  await playFromList(playContext.type, idx, playContext.playlistId || undefined);
};

const togglePlayPause = async () => {
  if (!audioRef.value || !audioRef.value.src) return;
  if (isPlaying.value) audioRef.value.pause();
  else await audioRef.value.play().catch(() => undefined);
};

const toggleFavoriteCurrent = () => {
  const tr = currentTrack.value;
  if (!tr) return;
  const i = favorites.value.findIndex((x) => x.uid === tr.uid);
  if (i >= 0) {
    favorites.value.splice(i, 1);
    showToast(t("toastRemovedFavorite"));
  } else {
    favorites.value.push(tr);
    showToast(t("toastAddedFavorite"));
  }
};

const handleDownloadCurrent = () => {
  const tr = currentTrack.value;
  if (!tr || !tr.audioUrl) {
    showToast(t("toastDownloadNotReady"));
    return;
  }
  window.open(tr.audioUrl, "_blank");
};

const addCurrentToPlaylist = () => {
  const plId = selectedPlaylistId.value;
  if (!plId) {
    showToast(t("toastNeedPlaylistSelected"));
    return;
  }
  const tr = currentTrack.value;
  if (!tr) {
    showToast(t("toastNoCurrentTrack"));
    return;
  }
  const pl = playlists.value.find((p) => p.id === plId);
  if (!pl) {
    showToast(t("toastNeedPlaylistSelected"));
    return;
  }
  if (pl.tracks.some((x) => x.uid === tr.uid)) {
    showToast(t("toastAlreadyInList"));
    return;
  }
  pl.tracks.push(tr);
  showToast(t("toastAddedToPlaylist"));
};

const createPlaylist = () => {
  let name = playlistNameInput.value.trim();
  if (!name) name = language.value === "zh" ? "未命名歌单" : "Untitled Playlist";
  const id = `pl-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  playlists.value.push({ id, name, tracks: [] });
  selectedPlaylistId.value = id;
  playlistModalVisible.value = false;
  playlistNameInput.value = "";
  showToast(t("toastPlaylistCreated"));
};

const canAutoLoadMore = () => !searchInProgress.value && !noMoreResults.value;
const requestMoreResults = async () => {
  const enabled = enabledSourceList.value;
  if (!enabled.length) return;
  enabled.forEach((src) => {
    if (src === "netease") perSourcePage.netease = (perSourcePage.netease || 1) + 1;
    else perSourceCurrentLimit[src] = (perSourceCurrentLimit[src] || perSourceLimit.value) + perSourceLimit.value;
  });
  await searchAllSources(false);
};

const submitSearch = async () => {
  noMoreResults.value = false;
  await searchAllSources(true);
};

const switchTab = (tab: PlayContextType) => {
  activeTab.value = tab;
  if (tab === "results") {
    playContext.type = "results";
    playContext.playlistId = null;
  } else if (tab === "favorites") {
    playContext.type = "favorites";
    playContext.playlistId = null;
  } else {
    playContext.type = "playlist";
    if (!selectedPlaylistId.value && playlists.value.length) {
      selectedPlaylistId.value = playlists.value[0].id;
    }
    playContext.playlistId = selectedPlaylistId.value || null;
  }
};

const selectPlayMode = (mode: PlayMode) => {
  playMode.value = mode;
  if (mode === "list") showToast(t("toastPlaymodeList"));
  else if (mode === "single") showToast(t("toastPlaymodeSingle"));
  else showToast(t("toastPlaymodeShuffle"));
};

const onProgressClick = (e: MouseEvent) => {
  if (!audioRef.value) return;
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  const dur = audioRef.value.duration || 0;
  audioRef.value.currentTime = Math.max(0, Math.min(dur, dur * ratio));
};

const onMiniScroll = async () => {
  const el = miniListRef.value;
  if (!el || !canAutoLoadMore()) return;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10) {
    await requestMoreResults();
  }
};

const onPlaylistMainScroll = async () => {
  const el = playlistMainRef.value;
  if (!el || activeTab.value !== "results" || !canAutoLoadMore()) return;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10) {
    await requestMoreResults();
  }
};

const onAudioTimeUpdate = async () => {
  if (!audioRef.value) return;
  const cur = audioRef.value.currentTime || 0;
  const dur = audioRef.value.duration || 0;
  currentTimeText.value = formatTime(cur);
  totalTimeText.value = formatTime(dur);
  progressRatio.value = dur > 0 ? cur / dur : 0;
  const intensity = Math.abs(Math.sin(cur * 2.3));
  audioLevel = 0.3 + 0.7 * intensity * (audioRef.value.volume || 1);
  await updateLyricHighlight(cur);
};

const onAudioPlay = () => {
  isPlaying.value = true;
  playerStatus.value = t("playerStatusPlaying");
};
const onAudioPause = () => {
  isPlaying.value = false;
  playerStatus.value = t("playerStatusPaused");
  audioLevel = 0;
};
const onAudioEnded = async () => {
  audioLevel = 0;
  await playNext("next");
};

const sourceLabel = (s: Source) => t(sourceKeyMap[s]);

const onGlobalKeydown = async (e: KeyboardEvent) => {
  const target = document.activeElement as HTMLElement | null;
  const tag = target?.tagName?.toLowerCase() || "";
  const typing = tag === "input" || tag === "textarea" || target?.isContentEditable;
  const anyModalOpen = playlistModalVisible.value || shortcutModalVisible.value;

  if (e.key === "Escape") {
    playlistModalVisible.value = false;
    shortcutModalVisible.value = false;
    return;
  }
  if (anyModalOpen) return;

  if (e.code === "Space" && !typing) {
    e.preventDefault();
    await togglePlayPause();
  }
  if (e.key === "ArrowRight" && !typing && audioRef.value) audioRef.value.currentTime += 5;
  if (e.key === "ArrowLeft" && !typing && audioRef.value) audioRef.value.currentTime = Math.max(0, audioRef.value.currentTime - 5);
  if (e.key === "ArrowUp" && !typing && audioRef.value) {
    audioRef.value.volume = Math.min(1, (audioRef.value.volume || 0) + 0.05);
    volume.value = audioRef.value.volume;
  }
  if (e.key === "ArrowDown" && !typing && audioRef.value) {
    audioRef.value.volume = Math.max(0, (audioRef.value.volume || 0) - 0.05);
    volume.value = audioRef.value.volume;
  }
  if ((e.key === "n" || e.key === "N") && !typing) await playNext("next");
  if ((e.key === "p" || e.key === "P") && !typing) await playNext("prev");
  if ((e.key === "f" || e.key === "F") && !typing) toggleFavoriteCurrent();
  if ((e.key === "l" || e.key === "L") && !typing) {
    lyricsAlt.value = !lyricsAlt.value;
    showToast(t("toastLyricStyleSwitched"));
  }
  if ((e.key === "m" || e.key === "M") && !typing && audioRef.value) {
    muted.value = !muted.value;
    audioRef.value.muted = muted.value;
  }
  if (e.key === "/" && !typing) {
    e.preventDefault();
    searchInputRef.value?.focus();
    searchInputRef.value?.select();
  }
};

const setupParticles = () => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  const parts: Array<{ x: number; y: number; vx: number; vy: number; r: number; hue: number; a: number; baseR: number }> = [];
  const N = 85;
  for (let i = 0; i < N; i += 1) {
    const base = 1 + Math.random() * 2.5;
    parts.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: base,
      baseR: base,
      hue: 200 + Math.random() * 120,
      a: 0.18 + Math.random() * 0.25,
    });
  }
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const mouseHandler = (e: MouseEvent) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  };
  window.addEventListener("mousemove", mouseHandler);

  const tick = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const pulse = 1 + audioLevel * 1.8;
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.hue += 0.08;
      if (p.x < -40) p.x = window.innerWidth + 40;
      if (p.x > window.innerWidth + 40) p.x = -40;
      if (p.y < -40) p.y = window.innerHeight + 40;
      if (p.y > window.innerHeight + 40) p.y = -40;
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const push = Math.max(0, 140 - dist) / 140;
      p.x += dx * 0.011 * push;
      p.y += dy * 0.011 * push;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.baseR * pulse, 0, Math.PI * 2);
      const light = Math.min(80, 58 + audioLevel * 38);
      ctx.fillStyle = `hsla(${p.hue},72%,${light}%,${p.a})`;
      ctx.fill();
    }
    ctx.lineWidth = 0.45;
    for (let i = 0; i < parts.length; i += 1) {
      for (let j = i + 1; j < parts.length; j += 1) {
        const a = parts[i];
        const b = parts[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 100) {
          const al = 0.1 * (1 - d / 100) * (0.6 + audioLevel * 1.5);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(120,160,255,${al})`;
          ctx.stroke();
        }
      }
    }
    particlesRaf = requestAnimationFrame(tick);
  };
  tick();

  onBeforeUnmount(() => {
    window.removeEventListener("resize", resize);
    window.removeEventListener("mousemove", mouseHandler);
    cancelAnimationFrame(particlesRaf);
  });
};

const setupRipple = () => {
  const handler = (e: PointerEvent) => {
    const tgt = e.target as HTMLElement | null;
    const target = tgt?.closest(".ripple-target, .btn, .track-item, .search-mini-item") as HTMLElement | null;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const max = Math.max(rect.width, rect.height);

    const outer = document.createElement("span");
    outer.className = "ripple-circle";
    outer.style.left = `${x}px`;
    outer.style.top = `${y}px`;
    outer.style.width = `${max * 2}px`;
    outer.style.height = `${max * 2}px`;

    const inner = document.createElement("span");
    inner.className = "ripple-circle-inner";
    inner.style.left = `${x}px`;
    inner.style.top = `${y}px`;
    inner.style.width = `${max * 1.4}px`;
    inner.style.height = `${max * 1.4}px`;

    target.appendChild(outer);
    target.appendChild(inner);
    setTimeout(() => outer.remove(), 800);
    setTimeout(() => inner.remove(), 800);
  };
  document.addEventListener("pointerdown", handler);
  onBeforeUnmount(() => document.removeEventListener("pointerdown", handler));
};

onMounted(() => {
  const savedLang = localStorage.getItem("pikachu-music-lang");
  if (savedLang === "zh" || savedLang === "en") language.value = savedLang;
  setLanguage(language.value);
  searchStatus.value = t("searchStatusIdle");
  playerStatus.value = t("playerStatusIdle");
  if (audioRef.value) audioRef.value.volume = volume.value;
  document.addEventListener("keydown", onGlobalKeydown);
  setupParticles();
  setupRipple();
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", onGlobalKeydown);
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <canvas ref="canvasRef" id="bg-canvas"></canvas>

  <div class="app">
    <header class="ripple-target">
      <div class="logo-area">
        <div class="pikachu-box ripple-target">
          <div class="pikachu-emoji">⚡</div>
        </div>
        <div class="title-text">
          <h1>{{ t("appTitle") }}</h1>
          <p>{{ t("authorLabel") }}</p>
        </div>
      </div>
      <div class="header-controls">
        <div class="lang-toggle ripple-target">
          <button class="lang-btn" :class="{ active: language === 'zh' }" @click="setLanguage('zh')">中</button>
          <button class="lang-btn" :class="{ active: language === 'en' }" @click="setLanguage('en')">EN</button>
        </div>
        <div class="shortcut-hint">{{ t("shortcutHint") }}</div>
        <button class="shortcut-toggle-btn ripple-target" @click="shortcutModalVisible = true">⌨️</button>
      </div>
    </header>

    <main class="layout">
      <section class="panel search-panel ripple-target">
        <div class="panel-header">
          <div class="panel-title"><span class="icon">🔍</span><span>{{ t("searchTitle") }}</span></div>
          <span class="chip">{{ t("searchSubtitle") }}</span>
        </div>

        <div class="search-panel-content">
          <div class="search-row ripple-target">
            <span class="search-prefix">🔍</span>
            <input
              ref="searchInputRef"
              v-model="searchKeyword"
              class="input"
              type="text"
              :placeholder="searchPlaceholder"
              @keydown.enter="submitSearch"
            />
            <button class="btn ripple-target" @click="submitSearch">{{ t("searchButton") }}</button>
          </div>

          <div class="source-row">
            <label class="source-chip ripple-target" v-for="s in (['migu','netease','qq','kuwo'] as Source[])" :key="s">
              <span class="source-dot" :class="s"></span>
              <input type="checkbox" v-model="enabledSources[s]" />
              <span>{{ sourceLabel(s) }}</span>
            </label>
          </div>

          <div class="limit-row">
            <span>{{ t("perSourceCount") }} {{ perSourceLimit }} {{ t("perSourceCountTail") }}</span>
            <select v-model.number="perSourceLimit">
              <option :value="10">10</option>
              <option :value="20">20</option>
              <option :value="30">30</option>
              <option :value="50">50</option>
            </select>
            <button class="btn btn-secondary ripple-target" @click="requestMoreResults">{{ t("loadMore") }}</button>
          </div>

          <div class="search-stats">
            <span>{{ searchStatus }}</span>
            <span>{{ interleavedResults.length }}</span>
          </div>

          <div ref="miniListRef" class="search-results-mini" @scroll="onMiniScroll">
            <div
              class="search-mini-item ripple-target"
              v-for="(track, i) in interleavedResults"
              :key="track.uid"
              @click="playFromList('results', i)"
            >
              <div class="mini-meta-main">
                <div class="mini-title">{{ track.title || "Unknown" }}</div>
                <div class="mini-artist">{{ track.artist }}</div>
              </div>
              <div class="mini-right">
                <div class="mini-badge">#{{ i + 1 }}</div>
                <div class="mini-source"><span class="source-dot" :class="track.source"></span><span>{{ sourceLabel(track.source) }}</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel player-panel ripple-target">
        <div class="panel-header">
          <div class="panel-title"><span class="icon">🎧</span><span>{{ t("playerTitle") }}</span></div>
          <span class="chip">{{ t("playerSubtitle") }}</span>
        </div>

        <div class="player-top">
          <div class="cover-wrapper">
            <img v-if="currentTrackCover" :src="currentTrackCover" alt="cover" />
            <div v-else class="cover-placeholder"><div class="cover-disc"></div></div>
          </div>
          <div class="player-main">
            <div class="track-title-row">
              <div class="track-text">
                <div class="track-title">{{ currentTrackTitle }}</div>
                <div class="track-artist">{{ currentTrackArtist }}</div>
                <div class="track-tags">
                  <span v-if="hasCurrentTrack" class="source-pill" :class="'source-' + (currentTrack?.source || '')">
                    <span class="source-dot" :class="currentTrack?.source || ''"></span>
                    <span>{{ trackSourceLabel }}</span>
                  </span>
                  <span v-if="currentTrackQuality" class="lossless-pill">{{ currentTrackQuality }}</span>
                </div>
              </div>
              <div class="player-actions">
                <div class="player-btn-row">
                  <button class="btn btn-secondary btn-icon ripple-target" :class="{ 'btn-fav-active': favActive }" @click="toggleFavoriteCurrent">❤</button>
                  <button class="btn btn-secondary btn-icon ripple-target" @click="handleDownloadCurrent">⬇</button>
                </div>
                <div class="status-pill">{{ playerStatus }}</div>
              </div>
            </div>

            <div class="player-controls">
              <div class="progress-row">
                <span class="progress-time">{{ currentTimeText }}</span>
                <div class="progress-bar-wrapper ripple-target" @click="onProgressClick">
                  <div class="progress-bar" :style="{ transform: `scaleX(${progressRatio})` }"></div>
                  <div class="progress-handle" :style="{ left: `${progressRatio * 100}%` }"></div>
                </div>
                <span class="progress-time">{{ totalTimeText }}</span>
              </div>
              <div class="control-row">
                <div class="control-main">
                  <button class="btn btn-secondary btn-icon ripple-target" @click="playNext('prev')">⏮</button>
                  <button class="btn play-btn ripple-target" @click="togglePlayPause">{{ isPlaying ? "⏸" : "▶" }}</button>
                  <button class="btn btn-secondary btn-icon ripple-target" @click="playNext('next')">⏭</button>
                </div>
                <div class="control-secondary">
                  <span>🔊</span>
                  <input
                    v-model.number="volume"
                    class="volume-slider"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    @input="audioRef && (audioRef.volume = volume)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div ref="lyricsContainerRef" class="lyrics-container" :class="{ 'alt-style': lyricsAlt }">
          <div class="lyrics-inner">
            <div class="lyrics-title-line">{{ currentTrackTitle }}<span v-if="currentTrackArtist"> - {{ currentTrackArtist }}</span></div>
            <div v-if="!lyricLines.length" class="lyrics-empty">{{ t("lyricsEmpty") }}</div>
            <div
              v-for="(line, i) in lyricLines"
              v-else
              :key="`${line.time}-${i}`"
              class="lyrics-line"
              :data-index="i"
              :class="{ active: i === currentLyricIndex }"
            >
              {{ line.text }}
            </div>
          </div>
        </div>

        <audio
          ref="audioRef"
          preload="metadata"
          @timeupdate="onAudioTimeUpdate"
          @play="onAudioPlay"
          @pause="onAudioPause"
          @ended="onAudioEnded"
        ></audio>
      </section>

      <section class="panel playlist-panel ripple-target">
        <div class="panel-header">
          <div class="panel-title"><span class="icon">📜</span><span>{{ t("playlistTitle") }}</span></div>
          <div class="playlist-tabs ripple-target">
            <div class="playlist-tab" :class="{ active: activeTab === 'results' }" @click="switchTab('results')">{{ t("tabResults") }}</div>
            <div class="playlist-tab" :class="{ active: activeTab === 'favorites' }" @click="switchTab('favorites')">{{ t("tabFavorites") }}</div>
            <div class="playlist-tab" :class="{ active: activeTab === 'playlist' }" @click="switchTab('playlist')">{{ t("tabCustomLists") }}</div>
          </div>
        </div>

        <div ref="playlistMainRef" class="playlist-main" @scroll="onPlaylistMainScroll">
          <div class="playlist-bar">
            <span class="playlist-info">{{ playlistInfoText }}</span>
            <div class="playlist-right-controls">
              <div v-if="activeTab === 'playlist'" class="playlist-select-row">
                <select v-model="selectedPlaylistId">
                  <option v-if="!playlists.length" value="">{{ language === "zh" ? "暂无歌单" : "No playlist" }}</option>
                  <option v-for="pl in playlists" :key="pl.id" :value="pl.id">{{ pl.name }}</option>
                </select>
                <button class="btn btn-secondary btn-icon ripple-target" @click="addCurrentToPlaylist">＋</button>
                <button class="btn btn-ghost ripple-target" @click="playlistModalVisible = true">{{ t("newPlaylist") }}</button>
              </div>
              <div class="playmode-row">
                <button class="playmode-btn ripple-target" :class="{ active: playMode === 'list' }" @click="selectPlayMode('list')">🔁</button>
                <button class="playmode-btn ripple-target" :class="{ active: playMode === 'single' }" @click="selectPlayMode('single')">🔂</button>
                <button class="playmode-btn ripple-target" :class="{ active: playMode === 'shuffle' }" @click="selectPlayMode('shuffle')">🔀</button>
              </div>
            </div>
          </div>

          <div class="playlist-list">
            <div class="track-item ripple-target" v-for="(track, idx) in activeList" :key="track.uid" :class="{ playing: currentTrack?.uid === track.uid }">
              <div class="track-index">{{ idx + 1 }}</div>
              <div class="track-meta" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)">
                <div class="track-meta-title">{{ track.title || "Unknown" }}</div>
                <div class="track-meta-sub">
                  <span>{{ track.artist }}</span>
                  <span><span class="source-dot" :class="track.source"></span> {{ sourceLabel(track.source) }}</span>
                </div>
              </div>
              <div class="track-actions">
                <button class="btn btn-secondary btn-icon ripple-target" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)">▶</button>
                <button
                  class="btn btn-secondary btn-icon ripple-target"
                  :class="{ 'btn-fav-active': favorites.some((x) => x.uid === track.uid) }"
                  @click="(() => { const i = favorites.findIndex((x) => x.uid === track.uid); if (i >= 0) { favorites.splice(i, 1); showToast(t('toastRemovedFavorite')); } else { favorites.push(track); showToast(t('toastAddedFavorite')); } })()"
                >
                  ❤
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>

  <div v-if="playlistModalVisible" class="modal-backdrop" @click.self="playlistModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <div class="modal-title-icon">🎵</div>
          <span>{{ t("modalNewPlaylistTitle") }}</span>
        </div>
        <button class="modal-close-btn" @click="playlistModalVisible = false">×</button>
      </div>
      <p class="modal-desc">{{ t("modalNewPlaylistDesc") }}</p>
      <input v-model="playlistNameInput" :placeholder="playlistNamePlaceholder" @keydown.enter="createPlaylist" />
      <div class="modal-actions">
        <button class="btn btn-ghost ripple-target" @click="playlistModalVisible = false">{{ t("modalCancel") }}</button>
        <button class="btn btn-secondary ripple-target" @click="createPlaylist">{{ t("modalConfirm") }}</button>
      </div>
    </div>
  </div>

  <div v-if="shortcutModalVisible" class="modal-backdrop" @click.self="shortcutModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <div class="modal-title-icon">⌨️</div>
          <span>{{ t("shortcutPanelTitle") }}</span>
        </div>
        <button class="modal-close-btn" @click="shortcutModalVisible = false">×</button>
      </div>
      <p class="modal-desc">{{ t("shortcutPanelDesc") }}</p>
      <div class="shortcut-grid">
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutPlayPause") }}</div><div class="shortcut-key"><kbd>Space</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutSeek") }}</div><div class="shortcut-key"><kbd>←</kbd><kbd>→</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutVolume") }}</div><div class="shortcut-key"><kbd>↑</kbd><kbd>↓</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutPrevNext") }}</div><div class="shortcut-key"><kbd>P</kbd><kbd>N</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutFav") }}</div><div class="shortcut-key"><kbd>F</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutLyricsFX") }}</div><div class="shortcut-key"><kbd>L</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutMute") }}</div><div class="shortcut-key"><kbd>M</kbd></div></div>
        <div class="shortcut-card"><div class="shortcut-label">{{ t("shortcutFocusSearch") }}</div><div class="shortcut-key"><kbd>/</kbd></div></div>
      </div>
      <p class="modal-desc">{{ t("shortcutCloseModal") }}</p>
    </div>
  </div>

  <div class="toast" :class="{ show: toastVisible }">{{ toastText }}</div>
</template>

<style scoped>
:global(:root) {
  --bg-dark: #02030a;
  --panel-glass: rgba(8, 10, 26, 0.32);
  --panel-glass-soft: rgba(10, 14, 35, 0.32);
  --accent: #f5c84c;
  --accent-pink: #ff7bb0;
  --accent-blue: #4ac8ff;
  --accent-green: #65f7c4;
  --accent-red: #ff5c7a;
  --text-main: #f5f6ff;
  --text-sub: #a1a6d0;
  --border-subtle: rgba(255, 255, 255, 0.12);
}

:global(body) {
  overflow: hidden;
  color: var(--text-main);
}

#bg-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 10% 0, #1b2340 0, transparent 55%),
    radial-gradient(circle at 90% 100%, #211a38 0, transparent 60%),
    #02030a;
}

.app {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 72px);
  margin: 28px 36px;
  padding: 10px 12px;
  gap: 10px;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: radial-gradient(circle at 0 0, rgba(255, 255, 255, 0.06), transparent 60%),
    radial-gradient(circle at 100% 100%, rgba(136, 196, 255, 0.1), transparent 60%), rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(14px);
  box-shadow: 0 0 40px rgba(0, 0, 0, 0.9), 0 0 120px rgba(136, 196, 255, 0.2);
}

.ripple-target, .btn, .track-item, .search-mini-item {
  position: relative;
  overflow: hidden;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  border-radius: 18px;
  border: 1px solid var(--border-subtle);
  background: linear-gradient(120deg, rgba(255, 255, 255, 0.06), rgba(7, 10, 30, 0.9));
}

.logo-area { display: flex; align-items: center; gap: 10px; }
.pikachu-box {
  width: 64px; height: 64px; border-radius: 50%; padding: 4px;
  background: radial-gradient(circle at 30% 0, rgba(255,255,255,.65), rgba(255,230,140,1));
  box-shadow: 0 0 18px rgba(255,215,130,.8);
  border: 2px solid rgba(255,238,190,1);
  display: flex; align-items: center; justify-content: center;
}
.pikachu-emoji { font-size: 30px; filter: drop-shadow(0 0 8px rgba(255, 210, 90, 0.8)); }
.title-text h1 { margin: 0; font-size: 18px; }
.title-text p { margin: 2px 0 0; font-size: 11px; color: var(--text-sub); }
.header-controls { display: flex; align-items: center; gap: 12px; font-size: 11px; color: var(--text-sub); }
.lang-toggle { display: inline-flex; border-radius: 999px; padding: 2px; border: 1px solid rgba(255,255,255,.18); background: rgba(0,0,0,.4); }
.lang-btn { border: none; background: transparent; padding: 3px 10px; border-radius: 999px; color: var(--text-sub); cursor: pointer; }
.lang-btn.active { background: radial-gradient(circle at 30% 0, rgba(255,255,255,.28), var(--accent)); color: #231b08; font-weight: 600; }
.shortcut-hint { max-width: 310px; text-align: right; }
.shortcut-toggle-btn { border: none; border-radius: 999px; width: 28px; height: 28px; background: rgba(0,0,0,.4); color: var(--text-sub); cursor: pointer; }

.layout {
  flex: 1; min-height: 0;
  display: grid;
  grid-template-columns: minmax(260px, 0.8fr) minmax(360px, 1.58fr) minmax(260px, 0.82fr);
  gap: 10px;
}
.panel {
  display: flex; flex-direction: column; min-height: 0;
  padding: 10px; border-radius: 18px; border: 1px solid var(--border-subtle);
  background: var(--panel-glass-soft);
}
.panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.panel-title { display: flex; gap: 6px; align-items: center; font-weight: 600; }
.chip { font-size: 10px; padding: 2px 8px; border-radius: 999px; background: rgba(0,0,0,.25); color: var(--text-sub); border: 1px solid rgba(255,255,255,.12); }

.btn {
  border: none; border-radius: 999px; padding: 6px 13px;
  background: radial-gradient(circle at 30% 0, rgba(255,255,255,.2), var(--accent));
  color: #231b08; font-size: 12px; cursor: pointer;
}
.btn-secondary { background: radial-gradient(circle at 30% 0, rgba(255,255,255,.05), rgba(80,100,180,.95)); color: var(--text-main); }
.btn-ghost { background: transparent; border: 1px solid rgba(255,255,255,.22); color: var(--text-sub); }
.btn-icon { width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
.btn-fav-active { background: radial-gradient(circle at 30% 0, rgba(255,255,255,.2), var(--accent-red)); color: #fff5f7; }
.input {
  flex: 1; padding: 7px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.18);
  background: rgba(5,7,20,.8); color: var(--text-main); font-size: 13px; outline: none;
}

.search-panel-content { display: flex; flex-direction: column; gap: 6px; min-height: 0; }
.search-row {
  display: flex; align-items: center; gap: 0; padding: 2px 2px 2px 10px; border-radius: 999px;
  background: rgba(4,6,20,.98); border: 1px solid rgba(255,255,255,.25);
}
.search-prefix { margin-right: 6px; }
.search-row .input { border: none; background: transparent; }
.source-row { display: flex; flex-wrap: wrap; gap: 6px; font-size: 11px; }
.source-chip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: rgba(4,6,20,.82); border: 1px solid rgba(255,255,255,.16); cursor: pointer; }
.source-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; box-shadow: 0 0 6px currentColor; }
.source-dot.migu { background:#ffb74d; color:#ffb74d; }
.source-dot.netease { background:#ff6b6b; color:#ff6b6b; }
.source-dot.qq { background:#4dd0e1; color:#4dd0e1; }
.source-dot.kuwo { background:#ba68c8; color:#ba68c8; }
.limit-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11px; color: var(--text-sub); }
.limit-row select { background: rgba(5,7,24,.8); border-radius: 999px; border: 1px solid rgba(255,255,255,.18); color: var(--text-main); padding: 3px 8px; }
.search-stats { display: flex; justify-content: space-between; font-size: 11px; color: var(--text-sub); }
.search-results-mini { flex: 1; min-height: 0; overflow-y: auto; padding-right: 4px; margin-top: 4px; }
.search-mini-item {
  display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; margin-bottom: 4px;
  border-radius: 10px; background: rgba(8,10,32,.78); border: 1px solid rgba(255,255,255,.05); font-size: 11px; cursor: pointer;
}
.mini-meta-main { display: flex; flex-direction: column; overflow: hidden; }
.mini-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mini-artist { font-size: 10px; color: var(--text-sub); }
.mini-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.mini-badge { font-size: 10px; padding: 2px 6px; border-radius: 999px; background: rgba(0,0,0,.4); }
.mini-source { display: flex; align-items: center; gap: 3px; font-size: 9px; }

.player-top { display: flex; gap: 10px; min-height: 165px; flex-shrink: 0; }
.cover-wrapper { width: 130px; height: 130px; border-radius: 18px; overflow: hidden; background: radial-gradient(circle at 30% 0, #34344b,#151628); }
.cover-wrapper img { width: 100%; height: 100%; object-fit: cover; }
.cover-placeholder { position: absolute; width: 130px; height: 130px; display: flex; align-items: center; justify-content: center; }
.cover-disc { width: 70px; height: 70px; border-radius: 50%; border: 10px solid rgba(0,0,0,.7); animation: disc-spin 12s linear infinite; }
@keyframes disc-spin { to { transform: rotate(360deg); } }
.player-main { flex: 1; display: flex; flex-direction: column; gap: 6px; }
.track-title-row { display: flex; justify-content: space-between; gap: 6px; }
.track-title { font-size: 18px; font-weight: 600; max-height: 48px; overflow: hidden; }
.track-artist { font-size: 12px; color: var(--text-sub); margin-top: 2px; }
.track-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; font-size: 10px; }
.source-pill { padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.18); display: inline-flex; gap: 4px; align-items: center; background: rgba(0,0,0,.35); }
.source-pill.source-migu { color:#ffb74d; background:rgba(255,183,77,.12); }
.source-pill.source-netease { color:#ff7b7b; background:rgba(255,107,107,.12); }
.source-pill.source-qq { color:#7ee5f0; background:rgba(77,208,225,.12); }
.source-pill.source-kuwo { color:#e2baff; background:rgba(186,104,200,.12); }
.lossless-pill { padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(164,255,224,.6); color: var(--accent-green); background: rgba(13,82,60,.8); }
.player-actions { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; font-size: 11px; }
.player-btn-row { display: flex; gap: 5px; }
.status-pill { padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.18); background: rgba(0,0,0,.35); color: var(--text-sub); }
.player-controls { margin-top: 4px; display: flex; flex-direction: column; gap: 6px; }
.progress-row { display: flex; align-items: center; gap: 6px; font-size: 11px; }
.progress-time { width: 42px; text-align: center; color: var(--text-sub); }
.progress-bar-wrapper { flex: 1; height: 6px; border-radius: 999px; background: rgba(5,7,22,.9); position: relative; cursor: pointer; overflow: hidden; }
.progress-bar { position: absolute; inset: 0; transform-origin: left center; transform: scaleX(0); background: linear-gradient(90deg, var(--accent-pink), var(--accent), var(--accent-blue)); }
.progress-handle { position: absolute; top: 50%; width: 10px; height: 10px; border-radius: 50%; background: #fffbe3; border: 2px solid #e6a52b; transform: translate(-50%, -50%); }
.control-row { display: flex; justify-content: space-between; align-items: center; }
.control-main { display: flex; align-items: center; gap: 6px; }
.play-btn { width: 40px; height: 40px; font-size: 18px; }
.control-secondary { display: flex; align-items: center; gap: 4px; font-size: 11px; }
.volume-slider { width: 90px; accent-color: var(--accent); }

.lyrics-container {
  flex: 1; min-height: 0; margin-top: 6px; padding: 10px 18px 8px; border-radius: 16px;
  background: rgba(4,6,20,.72); border: 1px solid rgba(255,255,255,.16); overflow-y: auto; overflow-x: hidden;
}
.lyrics-container.alt-style { box-shadow: inset 0 0 0 1px rgba(104,184,255,.5), 0 0 20px rgba(104,184,255,.3); }
.lyrics-inner { padding: 2px 4px 10px; text-align: center; max-width: 540px; margin: 0 auto; }
.lyrics-title-line { font-size: 14px; color: var(--text-sub); margin-bottom: 8px; }
.lyrics-line { font-size: 17px; color: rgba(196,199,235,.78); margin: 4px 0; opacity: .52; transition: transform .25s ease, color .25s ease, opacity .25s ease; }
.lyrics-line.active {
  opacity: 1; transform: scale(1.08);
  background: linear-gradient(120deg,#ffe6a7,#ff9bd4,#8fd5ff);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.lyrics-empty { font-size: 15px; color: var(--text-sub); margin-top: 18px; }

.playlist-main { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; padding-right: 4px; }
.playlist-tabs { display: inline-flex; border-radius: 999px; border: 1px solid rgba(255,255,255,.2); padding: 2px; background: rgba(0,0,0,.35); font-size: 11px; }
.playlist-tab { padding: 3px 10px; border-radius: 999px; cursor: pointer; color: var(--text-sub); }
.playlist-tab.active { background: radial-gradient(circle at 30% 0, rgba(255,255,255,.15), rgba(104,174,255,.9)); color: #02040a; font-weight: 600; }
.playlist-bar {
  display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--text-sub); gap: 6px;
  position: sticky; top: 0; z-index: 2; background: linear-gradient(180deg, rgba(7,10,30,.98), rgba(7,10,30,.85));
  border-bottom: 1px solid rgba(255,255,255,.08); padding-bottom: 4px; margin-bottom: 4px;
}
.playlist-info { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.playlist-right-controls, .playlist-select-row, .playmode-row { display: flex; align-items: center; gap: 6px; }
.playlist-select-row select {
  background: rgba(5,7,24,.8); border-radius: 999px; border: 1px solid rgba(255,255,255,.2); color: var(--text-main); padding: 3px 8px; font-size: 11px;
}
.playmode-btn { border: none; border-radius: 999px; width: 24px; height: 24px; background: rgba(0,0,0,.35); color: var(--text-sub); cursor: pointer; }
.playmode-btn.active { background: radial-gradient(circle at 30% 0, rgba(255,255,255,.18), rgba(110,190,255,.95)); color: #02030a; }
.track-item {
  display: grid; grid-template-columns: auto 1fr auto; gap: 6px; align-items: center;
  padding: 6px 8px; margin-bottom: 4px; border-radius: 10px; background: rgba(7,11,34,.86); border: 1px solid rgba(255,255,255,.06); font-size: 11px;
}
.track-item.playing { border-color: var(--accent); box-shadow: 0 0 14px rgba(245,200,76,.6); }
.track-index { width: 22px; text-align: right; color: var(--text-sub); }
.track-meta-title { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.track-meta-sub { display: flex; justify-content: space-between; gap: 4px; font-size: 10px; color: var(--text-sub); margin-top: 2px; }
.track-actions { display: flex; gap: 4px; justify-content: flex-end; }
.track-actions .btn-icon { width: 24px; height: 24px; font-size: 12px; }

.modal-backdrop { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; background: rgba(2,4,10,.58); }
.modal {
  width: min(420px, calc(100vw - 28px)); background: rgba(8,10,30,.95); border: 1px solid rgba(255,255,255,.16);
  border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,.8); padding: 14px;
}
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.modal-title-wrap { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.modal-title-icon { width: 26px; height: 26px; border-radius: 999px; display: grid; place-items: center; background: rgba(255,255,255,.08); }
.modal-close-btn { border: none; background: transparent; color: var(--text-sub); font-size: 22px; cursor: pointer; }
.modal-desc { margin: 0 0 8px; color: var(--text-sub); font-size: 12px; }
.modal input {
  width: 100%; background: rgba(5,7,22,.8); border: 1px solid rgba(255,255,255,.2); color: var(--text-main);
  border-radius: 10px; padding: 8px 10px; outline: none;
}
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.shortcut-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; margin-top: 8px; }
.shortcut-card { border: 1px solid rgba(255,255,255,.12); border-radius: 10px; padding: 8px; background: rgba(255,255,255,.03); }
.shortcut-label { font-size: 11px; color: var(--text-sub); margin-bottom: 6px; }
.shortcut-key { display: flex; flex-wrap: wrap; gap: 3px; }
.shortcut-key kbd { border: 1px solid rgba(255,255,255,.22); border-bottom-width: 2px; border-radius: 6px; padding: 1px 6px; font-size: 11px; }

.toast {
  position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 1500;
  padding: 8px 14px; border-radius: 999px; background: rgba(8,10,26,.96); border: 1px solid rgba(255,255,255,.15);
  font-size: 11px; color: var(--text-main); box-shadow: 0 12px 30px rgba(0,0,0,.9);
  opacity: 0; pointer-events: none; transition: opacity .2s ease, transform .2s ease;
}
.toast.show { opacity: 1; transform: translateX(-50%) translateY(-4px); }

:global(.ripple-circle), :global(.ripple-circle-inner) {
  position: absolute; border-radius: 50%; pointer-events: none; transform: translate(-50%,-50%) scale(0); opacity: .9; z-index: 20;
}
:global(.ripple-circle) {
  border: 2px solid rgba(255,223,140,.85);
  box-shadow: 0 0 14px rgba(255,223,140,.9);
  background: radial-gradient(circle, rgba(255,250,220,.45), rgba(255,223,140,0));
  animation: rippleOuter .75s cubic-bezier(0.22,0.61,0.36,1) forwards;
}
:global(.ripple-circle-inner) {
  border: 1px solid rgba(130,196,255,.9);
  box-shadow: 0 0 16px rgba(130,196,255,.9);
  background: radial-gradient(circle, rgba(255,255,255,.35), rgba(102,196,255,0));
  animation: rippleInner .75s cubic-bezier(0.22,0.61,0.36,1) forwards;
}
@keyframes rippleOuter { to { transform: translate(-50%,-50%) scale(2.4); opacity: 0; } }
@keyframes rippleInner { to { transform: translate(-50%,-50%) scale(1.8); opacity: 0; } }

@media (max-width: 1180px) {
  .app { margin: 16px; height: calc(100vh - 32px); }
  .layout {
    grid-template-columns: 1fr 1fr;
    grid-template-areas:
      "search player"
      "playlist playlist";
  }
  .search-panel { grid-area: search; }
  .player-panel { grid-area: player; }
  .playlist-panel { grid-area: playlist; }
}

@media (max-width: 920px) {
  .app { overflow-y: auto; height: auto; min-height: calc(100vh - 32px); }
  .layout {
    grid-template-columns: 1fr;
    grid-template-areas:
      "search"
      "player"
      "playlist";
  }
  .header-controls .shortcut-hint { display: none; }
  .player-top { flex-direction: column; min-height: 0; }
  .cover-wrapper { width: 100%; height: 220px; }
  .cover-placeholder { width: 100%; height: 220px; }
}
</style>
