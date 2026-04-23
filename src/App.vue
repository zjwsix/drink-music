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
  qqQualityText?: string | null;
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

const TEXT = {
  zh: {
    appTitle: "Drink Music",
    searchTitle: "Search",
    searchSubtitle: "Migu / Netease / QQ / Kuwo",
    searchButton: "Search",
    loadMore: "Load More",
    searchStatusIdle: "Type keyword and search",
    searchStatusSearching: "Searching...",
    searchStatusDone: "Search done",
    searchStatusNoSource: "Select at least one source",
    playerTitle: "Player",
    playerSubtitle: "Lyric highlight",
    playerStatusIdle: "Idle",
    playerStatusLoading: "Loading",
    playerStatusPlaying: "Playing",
    playerStatusPaused: "Paused",
    lyricsEmpty: "No lyrics",
    playlistTitle: "Playlist",
    tabResults: "Results",
    tabFavorites: "Favorites",
    tabCustomLists: "Playlists",
    playlistInfoResults: "Search results",
    playlistInfoFavorites: "Favorites",
    playlistInfoPlaylist: "Playlist",
    newPlaylist: "New",
    modalNewPlaylistTitle: "Create playlist",
    modalNewPlaylistDesc: "Input playlist name",
    modalConfirm: "Confirm",
    modalCancel: "Cancel",
    sourceMigu: "Migu",
    sourceNetease: "Netease",
    sourceQQ: "QQ",
    sourceKuwo: "Kuwo",
    toastNeedKeyword: "Input keyword first",
    toastSearchError: "Search failed",
    toastNoMore: "No more results",
    toastPlayError: "Playback failed",
    toastAddedFavorite: "Added favorite",
    toastRemovedFavorite: "Removed favorite",
    toastDownloadNotReady: "Track not ready",
    toastNeedPlaylistSelected: "Select playlist first",
    toastNoCurrentTrack: "No current track",
    toastAlreadyInList: "Already in list",
    toastAddedToPlaylist: "Added to playlist",
    toastPlaylistCreated: "Playlist created",
    toastPlaylistEmpty: "List is empty",
    toastPlaymodeList: "Play mode list",
    toastPlaymodeSingle: "Play mode single",
    toastPlaymodeShuffle: "Play mode shuffle",
    shortcutHint: "Space play/pause, arrows seek/volume, N/P next/prev, F favorite",
    shortcutPanelTitle: "Shortcuts",
    shortcutPanelDesc: "Keyboard shortcuts",
  },
  en: {
    appTitle: "Drink Music",
    searchTitle: "Search",
    searchSubtitle: "Migu / Netease / QQ / Kuwo",
    searchButton: "Search",
    loadMore: "Load More",
    searchStatusIdle: "Type keyword and search",
    searchStatusSearching: "Searching...",
    searchStatusDone: "Search done",
    searchStatusNoSource: "Select at least one source",
    playerTitle: "Player",
    playerSubtitle: "Lyric highlight",
    playerStatusIdle: "Idle",
    playerStatusLoading: "Loading",
    playerStatusPlaying: "Playing",
    playerStatusPaused: "Paused",
    lyricsEmpty: "No lyrics",
    playlistTitle: "Playlist",
    tabResults: "Results",
    tabFavorites: "Favorites",
    tabCustomLists: "Playlists",
    playlistInfoResults: "Search results",
    playlistInfoFavorites: "Favorites",
    playlistInfoPlaylist: "Playlist",
    newPlaylist: "New",
    modalNewPlaylistTitle: "Create playlist",
    modalNewPlaylistDesc: "Input playlist name",
    modalConfirm: "Confirm",
    modalCancel: "Cancel",
    sourceMigu: "Migu",
    sourceNetease: "Netease",
    sourceQQ: "QQ",
    sourceKuwo: "Kuwo",
    toastNeedKeyword: "Input keyword first",
    toastSearchError: "Search failed",
    toastNoMore: "No more results",
    toastPlayError: "Playback failed",
    toastAddedFavorite: "Added favorite",
    toastRemovedFavorite: "Removed favorite",
    toastDownloadNotReady: "Track not ready",
    toastNeedPlaylistSelected: "Select playlist first",
    toastNoCurrentTrack: "No current track",
    toastAlreadyInList: "Already in list",
    toastAddedToPlaylist: "Added to playlist",
    toastPlaylistCreated: "Playlist created",
    toastPlaylistEmpty: "List is empty",
    toastPlaymodeList: "Play mode list",
    toastPlaymodeSingle: "Play mode single",
    toastPlaymodeShuffle: "Play mode shuffle",
    shortcutHint: "Space play/pause, arrows seek/volume, N/P next/prev, F favorite",
    shortcutPanelTitle: "Shortcuts",
    shortcutPanelDesc: "Keyboard shortcuts",
  },
} as const;
type TextKey = keyof typeof TEXT.zh;

const LS = {
  lang: "drinkmusic.lang",
  favorites: "drinkmusic.favorites",
  playlists: "drinkmusic.playlists",
  playMode: "drinkmusic.playMode",
  volume: "drinkmusic.volume",
  muted: "drinkmusic.muted",
} as const;

const language = ref<Lang>("zh");
const perSourceLimit = ref(10);
const enabledSources = reactive<Record<Source, boolean>>({ migu: true, netease: true, qq: true, kuwo: true });
const perSourceCurrentLimit = reactive<Record<Source, number>>({ migu: 10, netease: 10, qq: 10, kuwo: 10 });
const perSourcePage = reactive<Record<Source, number>>({ migu: 1, netease: 1, qq: 1, kuwo: 1 });

const searchKeyword = ref("");
const searchResults = ref<Track[]>([]);
const trackMap = new Map<string, Track>();
const favorites = ref<Track[]>([]);
const playlists = ref<Playlist[]>([]);
const currentTrack = ref<Track | null>(null);
const playContext = reactive<{ type: PlayContextType; index: number; playlistId: string | null }>({ type: "results", index: -1, playlistId: null });
const playMode = ref<PlayMode>("list");
const activeTab = ref<PlayContextType>("results");
const selectedPlaylistId = ref("");
const lyricsAlt = ref(false);

const lyricLines = ref<LyricLine[]>([]);
const currentLyricIndex = ref(-1);
const isPlaying = ref(false);
const muted = ref(false);
const volume = ref(0.8);
const searchInProgress = ref(false);
const noMoreResults = ref(false);
const searchStatus = ref("");
const playerStatus = ref("");
const currentTimeText = ref("00:00");
const totalTimeText = ref("00:00");
const progressRatio = ref(0);
const playlistNameInput = ref("");

const shortcutModalVisible = ref(false);
const playlistModalVisible = ref(false);
const toastVisible = ref(false);
const toastText = ref("");

const audioRef = ref<HTMLAudioElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const miniListRef = ref<HTMLDivElement | null>(null);
const playlistMainRef = ref<HTMLDivElement | null>(null);
const lyricsContainerRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let particlesRaf = 0;
let audioLevel = 0;
let searchRequestId = 0;
let playRequestId = 0;

const t = (k: TextKey) => TEXT[language.value][k] ?? TEXT.zh[k] ?? k;
const sourceTextKey: Record<Source, TextKey> = { migu: "sourceMigu", netease: "sourceNetease", qq: "sourceQQ", kuwo: "sourceKuwo" };
const sourceLabel = (s: Source) => t(sourceTextKey[s]);
const enabledSourceList = computed(() => (Object.keys(enabledSources) as Source[]).filter((k) => enabledSources[k]));
const interleavedResults = computed(() => getInterleavedSearchList());
const currentPlaylist = computed(() => playlists.value.find((p) => p.id === selectedPlaylistId.value) ?? null);
const activeList = computed(() => (activeTab.value === "results" ? interleavedResults.value : activeTab.value === "favorites" ? favorites.value : currentPlaylist.value?.tracks ?? []));
const currentTrackTitle = computed(() => currentTrack.value?.title || "No track selected");
const currentTrackArtist = computed(() => currentTrack.value?.artist || "");
const currentTrackCover = computed(() => currentTrack.value?.cover || "");
const currentTrackQuality = computed(() => currentTrack.value?.qualityLabel || "");
const trackSourceLabel = computed(() => (currentTrack.value ? sourceLabel(currentTrack.value.source) : ""));
const favActive = computed(() => !!currentTrack.value && favorites.value.some((x) => x.uid === currentTrack.value!.uid));
const playlistInfoText = computed(() => activeTab.value === "results" ? t("playlistInfoResults") : activeTab.value === "favorites" ? t("playlistInfoFavorites") : currentPlaylist.value ? `${t("playlistInfoPlaylist")} - ${currentPlaylist.value.name}` : t("playlistInfoPlaylist"));

function saveJson(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function loadJson<T>(key: string, fallback: T): T { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } }
function persistPreferences() { saveJson(LS.playMode, playMode.value); saveJson(LS.volume, volume.value); saveJson(LS.muted, muted.value); saveJson(LS.lang, language.value); }
function persistCollections() { saveJson(LS.favorites, favorites.value); saveJson(LS.playlists, playlists.value); }

function showToast(msg: string) {
  toastText.value = msg;
  toastVisible.value = true;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastVisible.value = false; }, 1800);
}

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function inferQualityFromUrl(url: string | null) {
  if (!url) return { tag: null, label: null };
  const ext = (url.split("?")[0].match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
  if (["flac", "wav", "ape", "alac", "aiff"].includes(ext)) return { tag: "lossless", label: "LOSSLESS" };
  return { tag: "320k", label: "320K" };
}

function buildAudioCandidates(url: string | null) {
  if (!url) return [];
  const set = new Set<string>();
  const raw = url.trim();
  const push = (u: string) => { if (u) set.add(u); };
  push(raw);
  try {
    const decoded = decodeURIComponent(raw);
    push(decoded);
  } catch {}
  if (/^http:\/\//i.test(raw)) push(raw.replace(/^http:\/\//i, "https://"));
  return Array.from(set);
}

async function tryStartAudio(urls: string[]) {
  if (!audioRef.value || !urls.length) return false;
  const audio = audioRef.value;
  let lastError: unknown = null;
  for (const u of urls) {
    try {
      audio.pause();
      audio.src = u;
      audio.load();
      await audio.play();
      return true;
    } catch (e) {
      lastError = e;
      console.warn("play candidate failed", u, e);
    }
  }
  if (lastError) throw lastError;
  return false;
}

function parseLRC(txt: string | null): LyricLine[] {
  if (!txt) return [];
  const reg = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/;
  const out: LyricLine[] = [];
  for (const line of txt.split(/\r?\n/)) {
    const m = reg.exec(line);
    if (!m) continue;
    const text = line.replace(reg, "").trim();
    if (!text) continue;
    const min = parseInt(m[1], 10) || 0;
    const sec = parseInt(m[2], 10) || 0;
    const ms = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) : 0;
    out.push({ time: min * 60 + sec + ms / 1000, text });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

async function updateLyricHighlight(time: number) {
  if (!lyricLines.value.length) return;
  let idx = currentLyricIndex.value;
  if (idx < 0 || idx >= lyricLines.value.length || time < lyricLines.value[idx].time || (idx + 1 < lyricLines.value.length && time >= lyricLines.value[idx + 1].time)) {
    idx = lyricLines.value.findIndex((l, i) => {
      const n = lyricLines.value[i + 1];
      return n ? time >= l.time - 0.05 && time < n.time - 0.05 : time >= l.time - 0.05;
    });
  }
  if (idx < 0 || idx === currentLyricIndex.value) return;
  currentLyricIndex.value = idx;
  await nextTick();
  const box = lyricsContainerRef.value;
  const active = box?.querySelector<HTMLElement>(`.lyrics-line[data-index="${idx}"]`);
  if (box && active) box.scrollTo({ top: active.offsetTop - box.clientHeight * 0.45, behavior: "smooth" });
}

function getInterleavedSearchList() {
  const grouped: Record<Source, Track[]> = { migu: [], netease: [], qq: [], kuwo: [] };
  for (const tr of searchResults.value) grouped[tr.source].push(tr);
  for (const s of Object.keys(grouped) as Source[]) grouped[s].sort((a, b) => a.displayIndex - b.displayIndex);
  const order: Source[] = ["migu", "netease", "qq", "kuwo"];
  const ptr: Record<Source, number> = { migu: 0, netease: 0, qq: 0, kuwo: 0 };
  const out: Track[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const s of order) {
      if (ptr[s] < grouped[s].length) {
        out.push(grouped[s][ptr[s]]);
        ptr[s] += 1;
        added = true;
      }
    }
  }
  return out;
}

async function searchMigu(kw: string, limit: number) {
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(kw)}&n=&num=${encodeURIComponent(limit)}&type=json`;
  let added = 0;
  try {
    const json = await (await fetch(url)).json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    for (const it of json.data) {
      const uid = `migu-${kw}-${it.n}-${it.title}-${it.singer}`;
      if (trackMap.has(uid)) continue;
      const tr: Track = { uid, source: "migu", displayIndex: it.n || 0, keyword: kw, requestNum: limit, title: it.title || "", artist: it.singer || "", album: "", cover: null, audioUrl: null, lrc: null, lrcUrl: null, detailsLoaded: false, quality: null, qualityLabel: null };
      trackMap.set(uid, tr);
      searchResults.value.push(tr);
      added += 1;
    }
  } catch (e) { console.error("migu", e); }
  return added;
}

async function searchNetease(kw: string, page: number, num: number) {
  const url = `https://api.vkeys.cn/v2/music/netease?word=${encodeURIComponent(kw)}&page=${encodeURIComponent(page)}&num=${encodeURIComponent(num)}`;
  let added = 0;
  try {
    const json = await (await fetch(url)).json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    json.data.forEach((it: any, idx: number) => {
      const songId = String(it.id || "");
      if (!songId) return;
      const uid = `netease-${songId}`;
      if (trackMap.has(uid)) return;
      const tr: Track = { uid, source: "netease", displayIndex: (Math.max(1, page) - 1) * Math.max(1, num) + idx + 1, keyword: kw, songid: songId, title: it.song || "", artist: it.singer || "", album: it.album || "", cover: it.cover || null, audioUrl: null, lrc: null, lrcUrl: null, detailsLoaded: false, quality: null, qualityLabel: null };
      trackMap.set(uid, tr);
      searchResults.value.push(tr);
      added += 1;
    });
  } catch (e) { console.error("netease", e); }
  return added;
}

async function searchQQ(kw: string, limit: number) {
  const url = `https://tang.api.s01s.cn/music_open_api.php?msg=${encodeURIComponent(kw)}&type=json`;
  let added = 0;
  try {
    const json = await (await fetch(url)).json();
    const data = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
    data.slice(0, limit || data.length).forEach((it: any, idx: number) => {
      const mid = String(it.song_mid || "");
      if (!mid) return;
      const uid = `qq-${mid}`;
      if (trackMap.has(uid)) return;
      const tr: Track = { uid, source: "qq", displayIndex: idx + 1, keyword: kw, qqSearchKey: kw, qqId: mid, songid: mid, songMid: mid, title: it.song_title || "", artist: it.singer_name || "", album: "", cover: null, audioUrl: null, lrc: null, lrcUrl: null, detailsLoaded: false, quality: null, qualityLabel: null, qqQualityText: it.pay || null };
      trackMap.set(uid, tr);
      searchResults.value.push(tr);
      added += 1;
    });
  } catch (e) { console.error("qq", e); }
  return added;
}

async function searchKuwo(kw: string, limit: number) {
  const url = `https://kw-api.cenguigui.cn/?name=${encodeURIComponent(kw)}&page=1&limit=${encodeURIComponent(limit)}`;
  let added = 0;
  try {
    const json = await (await fetch(url)).json();
    if (json.code !== 200 || !Array.isArray(json.data)) return 0;
    json.data.forEach((it: any, idx: number) => {
      const rid = String(it.rid || "");
      if (!rid) return;
      const uid = `kuwo-${rid}`;
      if (trackMap.has(uid)) return;
      const tr: Track = { uid, source: "kuwo", displayIndex: idx + 1, keyword: kw, songid: rid, title: it.name || "", artist: it.artist || "", album: it.album || "", cover: it.pic || null, audioUrl: null, lrc: null, lrcUrl: null, detailsLoaded: false, quality: null, qualityLabel: null };
      trackMap.set(uid, tr);
      searchResults.value.push(tr);
      added += 1;
    });
  } catch (e) { console.error("kuwo", e); }
  return added;
}

async function searchAllSources(reset: boolean) {
  if (!searchKeyword.value.trim()) { showToast(t("toastNeedKeyword")); return; }
  if (!enabledSourceList.value.length) { showToast(t("searchStatusNoSource")); return; }
  const reqId = ++searchRequestId;
  searchInProgress.value = true;
  searchStatus.value = t("searchStatusSearching");

  if (reset) {
    (Object.keys(perSourceCurrentLimit) as Source[]).forEach((k) => (perSourceCurrentLimit[k] = perSourceLimit.value));
    (Object.keys(perSourcePage) as Source[]).forEach((k) => (perSourcePage[k] = 1));
    searchResults.value = [];
    trackMap.clear();
    noMoreResults.value = false;
  }

  const kw = searchKeyword.value.trim();
  const tasks: Promise<number>[] = [];
  for (const s of enabledSourceList.value) {
    const limit = perSourceCurrentLimit[s] || perSourceLimit.value;
    if (s === "migu") tasks.push(searchMigu(kw, limit));
    if (s === "netease") tasks.push(searchNetease(kw, perSourcePage.netease || 1, perSourceLimit.value));
    if (s === "qq") tasks.push(searchQQ(kw, limit));
    if (s === "kuwo") tasks.push(searchKuwo(kw, limit));
  }
  let added = 0;
  try {
    const result = await Promise.all(tasks);
    if (reqId !== searchRequestId) return;
    added = result.reduce((a, b) => a + (b || 0), 0);
  } catch (e) {
    if (reqId !== searchRequestId) return;
    console.error(e);
    showToast(t("toastSearchError"));
  }
  if (reqId !== searchRequestId) return;
  searchInProgress.value = false;
  searchStatus.value = t("searchStatusDone");
  if (!currentTrack.value && interleavedResults.value.length) await playFromList("results", 0);
  if (!reset) {
    if (added === 0) { noMoreResults.value = true; showToast(t("toastNoMore")); }
    else noMoreResults.value = false;
  }
}

async function fetchMiguDetails(track: Track) {
  const num = track.requestNum || perSourceCurrentLimit.migu || perSourceLimit.value;
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(track.keyword)}&n=${encodeURIComponent(track.displayIndex || 1)}&num=${encodeURIComponent(num)}&type=json`;
  const j = await (await fetch(url)).json();
  if (j.code !== 200) throw new Error("migu detail failed");
  track.title = j.title || track.title;
  track.artist = j.singer || track.artist;
  track.cover = j.cover || track.cover;
  track.audioUrl = j.music_url || track.audioUrl;
  track.lrcUrl = j.lrc_url || track.lrcUrl;
  track.pageUrl = j.link || track.pageUrl || null;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
  if (track.lrcUrl && !track.lrc) { try { track.lrc = await (await fetch(track.lrcUrl)).text(); } catch {} }
  track.detailsLoaded = true;
}

async function fetchNeteaseDetails(track: Track) {
  if (!track.songid) return;
  const metingApi = `https://api.qijieya.cn/meting/?type=song&id=${encodeURIComponent(track.songid)}`;
  const j = await (await fetch(metingApi)).json();
  if (!Array.isArray(j) || !j.length) throw new Error("netease detail empty");
  const d = j[0] || {};
  track.title = d.name || track.title;
  track.artist = d.artist || track.artist;
  track.audioUrl = d.url || track.audioUrl;
  track.cover = d.pic || track.cover;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
  try {
    const lyricApi = `https://api.vkeys.cn/v2/music/netease/lyric?id=${encodeURIComponent(track.songid)}`;
    const lj = await (await fetch(lyricApi)).json();
    if (lj && lj.code === 200 && lj.data) track.lrc = lj.data.lrc || track.lrc || null;
  } catch {}
  track.detailsLoaded = true;
}

async function fetchQQDetails(track: Track) {
  const msg = (track.qqSearchKey || track.keyword || `${track.title} ${track.artist}`).trim();
  const mid = (track.qqId || track.songMid || track.songid || "").trim();
  if (!mid) return;
  const url = `https://tang.api.s01s.cn/music_open_api.php?msg=${encodeURIComponent(msg)}&type=json&mid=${encodeURIComponent(mid)}`;
  const d = await (await fetch(url)).json();
  if (!d || typeof d !== "object" || !d.song_mid) throw new Error("qq detail invalid");
  track.title = d.song_title || d.song_name || track.title;
  track.artist = d.singer_name || track.artist;
  track.album = d.album_name || d.album_title || track.album || "";
  track.cover = d.album_pic || d.singer_pic || track.cover;
  track.pageUrl = d.song_h5_url || track.pageUrl || null;
  track.audioUrl = d.song_play_url_sq || d.song_play_url_pq || d.song_play_url_hq || d.song_play_url_standard || d.song_play_url_fq || d.song_play_url || track.audioUrl;
  track.lrc = d.song_lyric || d.lyric || track.lrc;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
  track.detailsLoaded = true;
}

async function fetchKuwoDetails(track: Track) {
  if (!track.songid) return;
  const api = `https://kw-api.cenguigui.cn/?id=${encodeURIComponent(track.songid)}&type=song&level=zp&format=json`;
  const j = await (await fetch(api)).json();
  if (!j || j.code !== 200 || !j.data) throw new Error("kuwo detail failed");
  const d = j.data;
  track.title = d.name || track.title;
  track.artist = d.artist || track.artist;
  track.album = d.album || track.album;
  track.cover = d.pic || track.cover;
  track.audioUrl = d.url || track.audioUrl;
  track.lrc = d.lyric || track.lrc || null;
  track.lrcUrl = null;
  const q = inferQualityFromUrl(track.audioUrl);
  track.quality = q.tag;
  track.qualityLabel = q.label;
  track.detailsLoaded = true;
}

async function ensureTrackDetails(track: Track) {
  if (track.detailsLoaded && track.audioUrl && (track.lrc || !track.lrcUrl)) return;
  playerStatus.value = t("playerStatusLoading");
  if (track.source === "migu") await fetchMiguDetails(track);
  else if (track.source === "netease") await fetchNeteaseDetails(track);
  else if (track.source === "kuwo") await fetchKuwoDetails(track);
  else await fetchQQDetails(track);
}

async function playTrack(track: Track, context?: { type: PlayContextType; index: number; playlistId: string | null }) {
  const reqId = ++playRequestId;
  currentTrack.value = track;
  if (context) { playContext.type = context.type; playContext.index = context.index; playContext.playlistId = context.playlistId; }
  playerStatus.value = t("playerStatusLoading");
  lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
  currentLyricIndex.value = -1;
  try {
    await ensureTrackDetails(track);
    if (reqId !== playRequestId) return;
    lyricLines.value = track.lrc ? parseLRC(track.lrc) : [];
    currentLyricIndex.value = -1;
    if (!audioRef.value || !track.audioUrl) { playerStatus.value = t("playerStatusIdle"); showToast(t("toastPlayError")); return; }
    const ok = await tryStartAudio(buildAudioCandidates(track.audioUrl));
    if (!ok) throw new Error("no playable audio candidate");
    if (reqId !== playRequestId) return;
    track.audioUrl = audioRef.value.currentSrc || track.audioUrl;
    playerStatus.value = t("playerStatusPlaying");
  } catch (e) {
    if (reqId !== playRequestId) return;
    console.error(e);
    playerStatus.value = t("playerStatusIdle");
    showToast(t("toastPlayError"));
  }
}

async function playFromList(type: PlayContextType, index: number, playlistId?: string) {
  const list = type === "results" ? interleavedResults.value : type === "favorites" ? favorites.value : playlists.value.find((p) => p.id === (playlistId || selectedPlaylistId.value))?.tracks || [];
  if (!list.length) { if (type !== "results") showToast(t("toastPlaylistEmpty")); return; }
  if (index < 0) index = list.length - 1;
  if (index >= list.length) index = 0;
  const plId = type === "playlist" ? (playlistId || selectedPlaylistId.value || null) : null;
  await playTrack(list[index], { type, index, playlistId: plId });
}

async function playNext(direction: "prev" | "next") {
  const list = playContext.type === "results" ? interleavedResults.value : playContext.type === "favorites" ? favorites.value : playlists.value.find((p) => p.id === playContext.playlistId)?.tracks || [];
  if (!list.length) return;
  let idx = playContext.index;
  if (idx < 0 || idx >= list.length) idx = 0;
  if (playMode.value === "single") {
    if (audioRef.value) { audioRef.value.currentTime = 0; await audioRef.value.play().catch(() => undefined); }
    return;
  }
  if (playMode.value === "shuffle" && list.length > 1) {
    let n = idx;
    while (n === idx) n = Math.floor(Math.random() * list.length);
    idx = n;
  } else if (playMode.value === "list") {
    idx = (idx + (direction === "prev" ? -1 : 1) + list.length) % list.length;
  }
  await playFromList(playContext.type, idx, playContext.playlistId || undefined);
}

async function togglePlayPause() {
  if (!audioRef.value || !audioRef.value.src) return;
  if (isPlaying.value) audioRef.value.pause();
  else await audioRef.value.play().catch(() => undefined);
}

function toggleFavoriteCurrent() {
  const tr = currentTrack.value;
  if (!tr) return;
  const i = favorites.value.findIndex((x) => x.uid === tr.uid);
  if (i >= 0) { favorites.value.splice(i, 1); showToast(t("toastRemovedFavorite")); }
  else { favorites.value.push(tr); showToast(t("toastAddedFavorite")); }
  persistCollections();
}

function handleDownloadCurrent() {
  const tr = currentTrack.value;
  if (!tr?.audioUrl) { showToast(t("toastDownloadNotReady")); return; }
  window.open(tr.audioUrl, "_blank");
}

function addCurrentToPlaylist() {
  const plId = selectedPlaylistId.value;
  if (!plId) { showToast(t("toastNeedPlaylistSelected")); return; }
  const tr = currentTrack.value;
  if (!tr) { showToast(t("toastNoCurrentTrack")); return; }
  const pl = playlists.value.find((p) => p.id === plId);
  if (!pl) { showToast(t("toastNeedPlaylistSelected")); return; }
  if (pl.tracks.some((x) => x.uid === tr.uid)) { showToast(t("toastAlreadyInList")); return; }
  pl.tracks.push(tr);
  persistCollections();
  showToast(t("toastAddedToPlaylist"));
}

function createPlaylist() {
  const name = playlistNameInput.value.trim() || "Untitled Playlist";
  const id = `pl-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  playlists.value.push({ id, name, tracks: [] });
  selectedPlaylistId.value = id;
  playlistNameInput.value = "";
  playlistModalVisible.value = false;
  persistCollections();
  showToast(t("toastPlaylistCreated"));
}

function canAutoLoadMore() { return !searchInProgress.value && !noMoreResults.value; }
async function requestMoreResults() {
  if (!enabledSourceList.value.length) return;
  for (const s of enabledSourceList.value) {
    if (s === "netease") perSourcePage.netease += 1;
    else perSourceCurrentLimit[s] += perSourceLimit.value;
  }
  await searchAllSources(false);
}
async function submitSearch() { noMoreResults.value = false; await searchAllSources(true); }

function switchTab(tab: PlayContextType) {
  activeTab.value = tab;
  if (tab === "playlist" && !selectedPlaylistId.value && playlists.value.length) selectedPlaylistId.value = playlists.value[0].id;
  if (tab === "results") { playContext.type = "results"; playContext.playlistId = null; }
  else if (tab === "favorites") { playContext.type = "favorites"; playContext.playlistId = null; }
  else { playContext.type = "playlist"; playContext.playlistId = selectedPlaylistId.value || null; }
}

function selectPlayMode(mode: PlayMode) {
  playMode.value = mode;
  persistPreferences();
  if (mode === "list") showToast(t("toastPlaymodeList"));
  else if (mode === "single") showToast(t("toastPlaymodeSingle"));
  else showToast(t("toastPlaymodeShuffle"));
}

function onProgressClick(e: MouseEvent) {
  if (!audioRef.value) return;
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  const dur = audioRef.value.duration || 0;
  audioRef.value.currentTime = Math.max(0, Math.min(dur, dur * ratio));
}

async function onMiniScroll() {
  const el = miniListRef.value;
  if (!el || !canAutoLoadMore()) return;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10) await requestMoreResults();
}
async function onPlaylistMainScroll() {
  const el = playlistMainRef.value;
  if (!el || activeTab.value !== "results" || !canAutoLoadMore()) return;
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10) await requestMoreResults();
}

async function onAudioTimeUpdate() {
  if (!audioRef.value) return;
  const cur = audioRef.value.currentTime || 0;
  const dur = audioRef.value.duration || 0;
  currentTimeText.value = formatTime(cur);
  totalTimeText.value = formatTime(dur);
  progressRatio.value = dur > 0 ? cur / dur : 0;
  const intensity = Math.abs(Math.sin(cur * 2.3));
  audioLevel = 0.3 + 0.7 * intensity * (audioRef.value.volume || 1);
  await updateLyricHighlight(cur);
}
function onAudioPlay() { isPlaying.value = true; playerStatus.value = t("playerStatusPlaying"); }
function onAudioPause() { isPlaying.value = false; playerStatus.value = t("playerStatusPaused"); audioLevel = 0; }
async function onAudioEnded() { audioLevel = 0; await playNext("next"); }

async function onGlobalKeydown(e: KeyboardEvent) {
  const target = document.activeElement as HTMLElement | null;
  const tag = target?.tagName?.toLowerCase() || "";
  const typing = tag === "input" || tag === "textarea" || target?.isContentEditable;
  const modalOpen = playlistModalVisible.value || shortcutModalVisible.value;
  if (e.key === "Escape") { playlistModalVisible.value = false; shortcutModalVisible.value = false; return; }
  if (modalOpen) return;

  if (e.code === "Space" && !typing) { e.preventDefault(); await togglePlayPause(); }
  if (e.key === "ArrowRight" && !typing && audioRef.value) audioRef.value.currentTime += 5;
  if (e.key === "ArrowLeft" && !typing && audioRef.value) audioRef.value.currentTime = Math.max(0, audioRef.value.currentTime - 5);
  if (e.key === "ArrowUp" && !typing && audioRef.value) { audioRef.value.volume = Math.min(1, (audioRef.value.volume || 0) + 0.05); volume.value = audioRef.value.volume; persistPreferences(); }
  if (e.key === "ArrowDown" && !typing && audioRef.value) { audioRef.value.volume = Math.max(0, (audioRef.value.volume || 0) - 0.05); volume.value = audioRef.value.volume; persistPreferences(); }
  if ((e.key === "n" || e.key === "N") && !typing) await playNext("next");
  if ((e.key === "p" || e.key === "P") && !typing) await playNext("prev");
  if ((e.key === "f" || e.key === "F") && !typing) toggleFavoriteCurrent();
  if ((e.key === "l" || e.key === "L") && !typing) lyricsAlt.value = !lyricsAlt.value;
  if ((e.key === "m" || e.key === "M") && !typing && audioRef.value) { muted.value = !muted.value; audioRef.value.muted = muted.value; persistPreferences(); }
  if (e.key === "/" && !typing) { e.preventDefault(); searchInputRef.value?.focus(); searchInputRef.value?.select(); }
}

function setupParticles() {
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
  const points: Array<{ x: number; y: number; vx: number; vy: number; r: number; hue: number; a: number }> = [];
  for (let i = 0; i < 80; i += 1) points.push({ x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: 1 + Math.random() * 2, hue: 200 + Math.random() * 120, a: 0.16 + Math.random() * 0.2 });
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const mouseHandler = (e: MouseEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
  window.addEventListener("mousemove", mouseHandler);
  const tick = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const pulse = 1 + audioLevel * 1.6;
    for (const p of points) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < -30) p.x = window.innerWidth + 30;
      if (p.x > window.innerWidth + 30) p.x = -30;
      if (p.y < -30) p.y = window.innerHeight + 30;
      if (p.y > window.innerHeight + 30) p.y = -30;
      const dx = p.x - mouse.x; const dy = p.y - mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const push = Math.max(0, 140 - dist) / 140;
      p.x += dx * 0.011 * push; p.y += dy * 0.011 * push;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * pulse, 0, Math.PI * 2);
      const light = Math.min(82, 58 + audioLevel * 35);
      ctx.fillStyle = `hsla(${p.hue},72%,${light}%,${p.a})`; ctx.fill();
    }
    particlesRaf = requestAnimationFrame(tick);
  };
  tick();
  onBeforeUnmount(() => { window.removeEventListener("resize", resize); window.removeEventListener("mousemove", mouseHandler); cancelAnimationFrame(particlesRaf); });
}

function setupRipple() {
  const handler = (e: PointerEvent) => {
    const target = (e.target as HTMLElement | null)?.closest(".ripple-target, .btn, .track-item, .search-mini-item") as HTMLElement | null;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const max = Math.max(rect.width, rect.height);
    const outer = document.createElement("span");
    outer.className = "ripple-circle";
    outer.style.left = `${x}px`; outer.style.top = `${y}px`; outer.style.width = `${max * 2}px`; outer.style.height = `${max * 2}px`;
    const inner = document.createElement("span");
    inner.className = "ripple-circle-inner";
    inner.style.left = `${x}px`; inner.style.top = `${y}px`; inner.style.width = `${max * 1.4}px`; inner.style.height = `${max * 1.4}px`;
    target.appendChild(outer); target.appendChild(inner);
    setTimeout(() => outer.remove(), 800); setTimeout(() => inner.remove(), 800);
  };
  document.addEventListener("pointerdown", handler);
  onBeforeUnmount(() => document.removeEventListener("pointerdown", handler));
}

function normalizeTrack(raw: any): Track {
  return {
    uid: String(raw.uid || ""),
    source: (raw.source || "migu") as Source,
    displayIndex: Number(raw.displayIndex || 0),
    keyword: String(raw.keyword || ""),
    title: String(raw.title || ""),
    artist: String(raw.artist || ""),
    album: String(raw.album || ""),
    cover: raw.cover ? String(raw.cover) : null,
    audioUrl: raw.audioUrl ? String(raw.audioUrl) : null,
    lrc: raw.lrc ? String(raw.lrc) : null,
    lrcUrl: raw.lrcUrl ? String(raw.lrcUrl) : null,
    detailsLoaded: !!raw.detailsLoaded,
    quality: raw.quality ? String(raw.quality) : null,
    qualityLabel: raw.qualityLabel ? String(raw.qualityLabel) : null,
    songid: raw.songid ? String(raw.songid) : undefined,
    qqId: raw.qqId ? String(raw.qqId) : undefined,
    songMid: raw.songMid ? String(raw.songMid) : undefined,
    qqSearchKey: raw.qqSearchKey ? String(raw.qqSearchKey) : undefined,
    qqQualityText: raw.qqQualityText ? String(raw.qqQualityText) : null,
    requestNum: raw.requestNum ? Number(raw.requestNum) : undefined,
    pageUrl: raw.pageUrl ? String(raw.pageUrl) : null,
  };
}

onMounted(() => {
  const savedLang = localStorage.getItem(LS.lang) as Lang | null;
  if (savedLang === "zh" || savedLang === "en") language.value = savedLang;
  const savedPlayMode = localStorage.getItem(LS.playMode) as PlayMode | null;
  if (savedPlayMode === "list" || savedPlayMode === "single" || savedPlayMode === "shuffle") playMode.value = savedPlayMode;
  const savedVol = Number(localStorage.getItem(LS.volume));
  if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) volume.value = savedVol;
  const savedMuted = localStorage.getItem(LS.muted);
  if (savedMuted === "true" || savedMuted === "false") muted.value = savedMuted === "true";
  favorites.value = loadJson<any[]>(LS.favorites, []).map(normalizeTrack).filter((x) => !!x.uid);
  playlists.value = loadJson<any[]>(LS.playlists, [])
    .map((p: any) => ({ id: String(p.id || ""), name: String(p.name || ""), tracks: Array.isArray(p.tracks) ? p.tracks.map(normalizeTrack).filter((x: Track) => !!x.uid) : [] }))
    .filter((p: Playlist) => !!p.id);
  if (playlists.value.length) selectedPlaylistId.value = playlists.value[0].id;

  document.title = t("appTitle");
  searchStatus.value = t("searchStatusIdle");
  playerStatus.value = t("playerStatusIdle");
  if (audioRef.value) { audioRef.value.volume = volume.value; audioRef.value.muted = muted.value; }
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
          <div class="logo-dot" aria-label="Drink Music">
            <svg class="icon-svg logo-svg" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 4v11.5a2.75 2.75 0 1 1-1.5-2.46V6.2l9-2.2v9.5a2.75 2.75 0 1 1-1.5-2.46V5.92L9 7.35z" />
            </svg>
          </div>
          <div class="title-text"><h1>{{ t("appTitle") }}</h1></div>
        </div>
      <div class="header-controls">
        <div class="lang-toggle ripple-target">
          <button class="lang-btn" :class="{ active: language === 'zh' }" @click="language='zh'; persistPreferences()">ZH</button>
          <button class="lang-btn" :class="{ active: language === 'en' }" @click="language='en'; persistPreferences()">EN</button>
        </div>
        <div class="shortcut-hint">{{ t("shortcutHint") }}</div>
        <button class="shortcut-toggle-btn ripple-target" @click="shortcutModalVisible = true">KB</button>
      </div>
    </header>

    <main class="layout">
      <section class="panel search-panel ripple-target">
        <div class="panel-header">
          <div class="panel-title">{{ t("searchTitle") }}</div>
          <span class="chip">{{ t("searchSubtitle") }}</span>
        </div>
        <div class="search-panel-content">
          <div class="search-row ripple-target">
            <input ref="searchInputRef" v-model="searchKeyword" class="input" placeholder="song / artist" @keydown.enter="submitSearch" />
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
            <span>Limit {{ perSourceLimit }}</span>
            <select v-model.number="perSourceLimit">
              <option :value="10">10</option><option :value="20">20</option><option :value="30">30</option><option :value="50">50</option>
            </select>
            <button class="btn btn-secondary ripple-target" @click="requestMoreResults">{{ t("loadMore") }}</button>
          </div>
          <div class="search-stats"><span>{{ searchStatus }}</span><span>{{ interleavedResults.length }}</span></div>
          <div ref="miniListRef" class="search-results-mini" @scroll="onMiniScroll">
            <div class="search-mini-item ripple-target" v-for="(track, i) in interleavedResults" :key="track.uid" @click="playFromList('results', i)">
              <div class="mini-meta-main"><div class="mini-title">{{ track.title || "Unknown" }}</div><div class="mini-artist">{{ track.artist }}</div></div>
              <div class="mini-right"><div class="mini-badge">#{{ i + 1 }}</div><div class="mini-source"><span class="source-dot" :class="track.source"></span><span>{{ sourceLabel(track.source) }}</span></div></div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel player-panel ripple-target">
        <div class="panel-header"><div class="panel-title">{{ t("playerTitle") }}</div><span class="chip">{{ t("playerSubtitle") }}</span></div>
        <div class="player-top">
          <div class="cover-wrapper"><img v-if="currentTrackCover" :src="currentTrackCover" alt="cover" /><div v-else class="cover-placeholder">DISC</div></div>
          <div class="player-main">
            <div class="track-title-row">
              <div class="track-text">
                <div class="track-title">{{ currentTrackTitle }}</div><div class="track-artist">{{ currentTrackArtist }}</div>
                <div class="track-tags"><span v-if="currentTrack" class="source-pill"><span class="source-dot" :class="currentTrack.source"></span><span>{{ trackSourceLabel }}</span></span><span v-if="currentTrackQuality" class="lossless-pill">{{ currentTrackQuality }}</span></div>
              </div>
              <div class="player-actions"><div class="player-btn-row"><button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': favActive }" @click="toggleFavoriteCurrent" title="Favorite"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="handleDownloadCurrent" title="Download"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v9.2l2.8-2.8 1.4 1.4-5.2 5.2-5.2-5.2 1.4-1.4 2.8 2.8zM5 18h14v2H5z" /></svg></button></div><div class="status-pill">{{ playerStatus }}</div></div>
            </div>
            <div class="player-controls">
              <div class="progress-row"><span class="progress-time">{{ currentTimeText }}</span><div class="progress-bar-wrapper ripple-target" @click="onProgressClick"><div class="progress-bar" :style="{ transform: `scaleX(${progressRatio})` }"></div><div class="progress-handle" :style="{ left: `${progressRatio * 100}%` }"></div></div><span class="progress-time">{{ totalTimeText }}</span></div>
              <div class="control-row"><div class="control-main"><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playNext('prev')" title="Previous"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h2v12H8zM17.5 18 10 12l7.5-6z" /></svg></button><button class="btn play-btn icon-btn ripple-target" @click="togglePlayPause" :title="isPlaying ? 'Pause' : 'Play'"><svg v-if="isPlaying" class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z" /></svg><svg v-else class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playNext('next')" title="Next"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6h2v12h-2zM6.5 18 14 12 6.5 6z" /></svg></button></div><div class="control-secondary"><span>Vol</span><input v-model.number="volume" class="volume-slider" type="range" min="0" max="1" step="0.01" @input="if (audioRef) { audioRef.volume = volume; persistPreferences(); }" /></div></div>
            </div>
          </div>
        </div>
        <div ref="lyricsContainerRef" class="lyrics-container" :class="{ 'alt-style': lyricsAlt }"><div class="lyrics-inner"><div class="lyrics-title-line">{{ currentTrackTitle }}<span v-if="currentTrackArtist"> - {{ currentTrackArtist }}</span></div><div v-if="!lyricLines.length" class="lyrics-empty">{{ t("lyricsEmpty") }}</div><div v-else v-for="(line, i) in lyricLines" :key="`${line.time}-${i}`" class="lyrics-line" :data-index="i" :class="{ active: i === currentLyricIndex }">{{ line.text }}</div></div></div>
        <audio ref="audioRef" preload="metadata" crossorigin="anonymous" referrerpolicy="no-referrer" @timeupdate="onAudioTimeUpdate" @play="onAudioPlay" @pause="onAudioPause" @ended="onAudioEnded"></audio>
      </section>

      <section class="panel playlist-panel ripple-target">
        <div class="panel-header"><div class="panel-title">{{ t("playlistTitle") }}</div><div class="playlist-tabs ripple-target"><div class="playlist-tab" :class="{ active: activeTab === 'results' }" @click="switchTab('results')">{{ t("tabResults") }}</div><div class="playlist-tab" :class="{ active: activeTab === 'favorites' }" @click="switchTab('favorites')">{{ t("tabFavorites") }}</div><div class="playlist-tab" :class="{ active: activeTab === 'playlist' }" @click="switchTab('playlist')">{{ t("tabCustomLists") }}</div></div></div>
        <div ref="playlistMainRef" class="playlist-main" @scroll="onPlaylistMainScroll">
          <div class="playlist-bar">
            <span class="playlist-info">{{ playlistInfoText }}</span>
            <div class="playlist-right-controls">
              <div v-if="activeTab === 'playlist'" class="playlist-select-row"><select v-model="selectedPlaylistId"><option v-if="!playlists.length" value="">No playlist</option><option v-for="pl in playlists" :key="pl.id" :value="pl.id">{{ pl.name }}</option></select><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="addCurrentToPlaylist" title="Add current"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v14h-2zM5 11h14v2H5z" /></svg></button><button class="btn btn-ghost ripple-target" @click="playlistModalVisible = true">{{ t("newPlaylist") }}</button></div>
              <div class="playmode-row"><button class="playmode-btn ripple-target" :class="{ active: playMode === 'list' }" @click="selectPlayMode('list')" title="List">LIST</button><button class="playmode-btn ripple-target" :class="{ active: playMode === 'single' }" @click="selectPlayMode('single')" title="Single">ONE</button><button class="playmode-btn ripple-target" :class="{ active: playMode === 'shuffle' }" @click="selectPlayMode('shuffle')" title="Shuffle">RAND</button></div>
            </div>
          </div>
          <div class="playlist-list">
            <div class="track-item ripple-target" v-for="(track, idx) in activeList" :key="track.uid" :class="{ playing: currentTrack?.uid === track.uid }">
              <div class="track-index">{{ idx + 1 }}</div>
              <div class="track-meta" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)"><div class="track-meta-title">{{ track.title || 'Unknown' }}</div><div class="track-meta-sub"><span>{{ track.artist }}</span><span><span class="source-dot" :class="track.source"></span> {{ sourceLabel(track.source) }}</span></div></div>
              <div class="track-actions"><button class="btn btn-secondary btn-icon icon-btn ripple-target" @click="playFromList(activeTab, idx, selectedPlaylistId || undefined)" title="Play"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button><button class="btn btn-secondary btn-icon icon-btn ripple-target" :class="{ 'btn-fav-active': favorites.some((x) => x.uid === track.uid) }" @click="(() => { const i = favorites.findIndex((x) => x.uid === track.uid); if (i >= 0) { favorites.splice(i, 1); showToast(t('toastRemovedFavorite')); } else { favorites.push(track); showToast(t('toastAddedFavorite')); } persistCollections(); })()" title="Favorite"><svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.9 14a4.9 4.9 0 0 1 7-6.8L12 7.3l.1-.1a4.9 4.9 0 0 1 7 6.8z" /></svg></button></div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>

  <div v-if="playlistModalVisible" class="modal-backdrop" @click.self="playlistModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header"><div class="modal-title-wrap">{{ t("modalNewPlaylistTitle") }}</div><button class="modal-close-btn" @click="playlistModalVisible = false">x</button></div>
      <p class="modal-desc">{{ t("modalNewPlaylistDesc") }}</p>
      <input v-model="playlistNameInput" placeholder="playlist name" @keydown.enter="createPlaylist" />
      <div class="modal-actions"><button class="btn btn-ghost ripple-target" @click="playlistModalVisible = false">{{ t("modalCancel") }}</button><button class="btn btn-secondary ripple-target" @click="createPlaylist">{{ t("modalConfirm") }}</button></div>
    </div>
  </div>

  <div v-if="shortcutModalVisible" class="modal-backdrop" @click.self="shortcutModalVisible = false">
    <div class="modal ripple-target">
      <div class="modal-header"><div class="modal-title-wrap">{{ t("shortcutPanelTitle") }}</div><button class="modal-close-btn" @click="shortcutModalVisible = false">x</button></div>
      <p class="modal-desc">{{ t("shortcutPanelDesc") }}</p>
      <div class="shortcut-grid"><div class="shortcut-card">Space play/pause</div><div class="shortcut-card">Arrow left/right seek</div><div class="shortcut-card">Arrow up/down volume</div><div class="shortcut-card">N/P next/prev</div><div class="shortcut-card">F favorite</div><div class="shortcut-card">M mute</div><div class="shortcut-card">L lyric fx</div><div class="shortcut-card">/ focus search</div></div>
    </div>
  </div>

  <div class="toast" :class="{ show: toastVisible }">{{ toastText }}</div>
</template>

<style scoped>
:global(:root) { --bg-dark:#02030a; --panel-glass:rgba(8,10,26,.32); --panel-glass-soft:rgba(10,14,35,.32); --accent:#f5c84c; --accent-red:#ff5c7a; --text-main:#f5f6ff; --text-sub:#a1a6d0; --border-subtle:rgba(255,255,255,.12); }
:global(body) { overflow:hidden; color:var(--text-main); }
#bg-canvas { position:fixed; inset:0; width:100%; height:100%; z-index:0; pointer-events:none; background:#02030a; }
.app { position:relative; z-index:1; display:flex; flex-direction:column; height:calc(100vh - 32px); margin:16px; padding:10px; gap:10px; border-radius:20px; border:1px solid rgba(255,255,255,.14); background:rgba(0,0,0,.45); backdrop-filter:blur(12px); }
.ripple-target,.btn,.track-item,.search-mini-item { position:relative; overflow:hidden; }
header { display:flex; align-items:center; justify-content:space-between; padding:8px 12px; border-radius:14px; border:1px solid var(--border-subtle); background:rgba(7,10,30,.9); }
.logo-area { display:flex; align-items:center; gap:10px; } .logo-dot { width:38px; height:38px; border-radius:999px; display:grid; place-items:center; background:var(--accent); color:#1b1303; font-weight:700; }
.logo-svg { width:20px; height:20px; }
.title-text h1 { margin:0; font-size:17px; }
.header-controls { display:flex; align-items:center; gap:10px; font-size:11px; color:var(--text-sub); }
.lang-toggle { display:inline-flex; border:1px solid rgba(255,255,255,.2); border-radius:999px; padding:2px; }
.lang-btn { border:0; background:transparent; color:var(--text-sub); padding:3px 9px; border-radius:999px; cursor:pointer; } .lang-btn.active { background:var(--accent); color:#1f1403; }
.shortcut-toggle-btn { width:30px; height:30px; border-radius:999px; border:0; background:rgba(0,0,0,.4); color:var(--text-main); cursor:pointer; }
.layout { flex:1; min-height:0; display:grid; grid-template-columns:minmax(260px,.85fr) minmax(360px,1.5fr) minmax(260px,.85fr); gap:10px; }
.panel { display:flex; flex-direction:column; min-height:0; padding:10px; border-radius:16px; border:1px solid var(--border-subtle); background:var(--panel-glass-soft); }
.panel-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; } .panel-title { font-weight:600; }
.chip { font-size:10px; color:var(--text-sub); border:1px solid rgba(255,255,255,.15); padding:2px 8px; border-radius:999px; }
.btn { border:0; border-radius:999px; padding:6px 12px; background:var(--accent); color:#221603; cursor:pointer; } .btn-secondary { background:rgba(95,120,190,.95); color:#fff; } .btn-ghost { background:transparent; border:1px solid rgba(255,255,255,.22); color:var(--text-sub); } .btn-icon { width:28px; height:28px; padding:0; display:inline-flex; justify-content:center; align-items:center; } .btn-fav-active { background:var(--accent-red); color:#fff; }
.icon-btn { font-size:0; line-height:0; }
.icon-svg { width:14px; height:14px; fill:currentColor; stroke:currentColor; stroke-width:.6; vector-effect:non-scaling-stroke; }
.input { flex:1; border-radius:999px; border:1px solid rgba(255,255,255,.2); background:rgba(5,7,20,.85); color:#fff; padding:7px 10px; }
.search-panel-content { display:flex; flex-direction:column; gap:6px; min-height:0; } .search-row { display:flex; gap:6px; align-items:center; } .source-row { display:flex; flex-wrap:wrap; gap:6px; font-size:11px; } .source-chip { display:inline-flex; align-items:center; gap:4px; border:1px solid rgba(255,255,255,.16); border-radius:999px; padding:4px 8px; }
.source-dot { width:8px; height:8px; border-radius:50%; display:inline-block; box-shadow:0 0 5px currentColor; } .source-dot.migu { background:#ffb74d; color:#ffb74d; } .source-dot.netease { background:#ff6b6b; color:#ff6b6b; } .source-dot.qq { background:#4dd0e1; color:#4dd0e1; } .source-dot.kuwo { background:#ba68c8; color:#ba68c8; }
.limit-row { display:flex; gap:6px; align-items:center; justify-content:space-between; color:var(--text-sub); font-size:11px; } .limit-row select { border-radius:999px; background:rgba(5,7,24,.85); border:1px solid rgba(255,255,255,.2); color:#fff; padding:3px 8px; }
.search-stats { display:flex; justify-content:space-between; color:var(--text-sub); font-size:11px; } .search-results-mini { flex:1; min-height:0; overflow-y:auto; padding-right:4px; }
.search-mini-item { display:flex; justify-content:space-between; align-items:center; padding:6px 8px; margin-bottom:4px; border-radius:10px; background:rgba(8,10,32,.8); cursor:pointer; } .mini-meta-main { display:flex; flex-direction:column; overflow:hidden; } .mini-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .mini-artist { color:var(--text-sub); font-size:10px; } .mini-right { display:flex; flex-direction:column; align-items:flex-end; } .mini-badge { font-size:10px; padding:2px 6px; border-radius:999px; background:rgba(0,0,0,.4); } .mini-source { display:flex; align-items:center; gap:3px; font-size:9px; }
.player-top { display:flex; gap:10px; min-height:165px; } .cover-wrapper { width:120px; height:120px; border-radius:12px; overflow:hidden; background:rgba(20,22,35,.9); display:grid; place-items:center; } .cover-wrapper img { width:100%; height:100%; object-fit:cover; } .cover-placeholder { color:var(--text-sub); }
.player-main { flex:1; display:flex; flex-direction:column; gap:6px; } .track-title-row { display:flex; justify-content:space-between; gap:6px; } .track-title { font-size:18px; font-weight:600; } .track-artist { font-size:12px; color:var(--text-sub); } .track-tags { display:flex; gap:4px; margin-top:4px; } .source-pill { border:1px solid rgba(255,255,255,.18); border-radius:999px; padding:2px 8px; display:inline-flex; gap:4px; align-items:center; } .lossless-pill { border:1px solid rgba(164,255,224,.6); color:#65f7c4; background:rgba(13,82,60,.8); border-radius:999px; padding:2px 8px; }
.player-actions { display:flex; flex-direction:column; align-items:flex-end; gap:6px; } .player-btn-row { display:flex; gap:4px; } .status-pill { border:1px solid rgba(255,255,255,.18); border-radius:999px; padding:2px 8px; color:var(--text-sub); font-size:11px; }
.player-controls { display:flex; flex-direction:column; gap:6px; } .progress-row { display:flex; align-items:center; gap:6px; } .progress-time { width:42px; text-align:center; color:var(--text-sub); font-size:11px; } .progress-bar-wrapper { flex:1; height:6px; border-radius:999px; background:rgba(5,7,22,.9); position:relative; cursor:pointer; overflow:hidden; } .progress-bar { position:absolute; inset:0; transform-origin:left center; background:linear-gradient(90deg,#ff7bb0,#f5c84c,#4ac8ff); } .progress-handle { position:absolute; top:50%; width:10px; height:10px; border-radius:50%; background:#fffbe3; border:2px solid #e6a52b; transform:translate(-50%,-50%); }
.control-row { display:flex; justify-content:space-between; align-items:center; } .control-main { display:flex; gap:6px; } .play-btn { width:44px; } .play-btn .icon-svg { width:16px; height:16px; } .control-secondary { display:flex; align-items:center; gap:4px; } .volume-slider { width:100px; }
.lyrics-container { flex:1; min-height:0; margin-top:6px; border:1px solid rgba(255,255,255,.16); border-radius:12px; overflow-y:auto; padding:10px; background:rgba(4,6,20,.72); } .lyrics-container.alt-style { box-shadow:inset 0 0 0 1px rgba(104,184,255,.45), 0 0 14px rgba(104,184,255,.2); } .lyrics-inner { text-align:center; max-width:520px; margin:0 auto; } .lyrics-title-line { font-size:13px; color:var(--text-sub); margin-bottom:8px; } .lyrics-line { margin:4px 0; opacity:.55; transition:all .2s ease; } .lyrics-line.active { opacity:1; transform:scale(1.05); color:#fff7d5; } .lyrics-empty { color:var(--text-sub); margin-top:18px; }
.playlist-main { flex:1; min-height:0; overflow-y:auto; display:flex; flex-direction:column; } .playlist-tabs { display:inline-flex; border:1px solid rgba(255,255,255,.2); border-radius:999px; padding:2px; } .playlist-tab { padding:3px 10px; border-radius:999px; cursor:pointer; color:var(--text-sub); } .playlist-tab.active { background:rgba(110,190,255,.95); color:#02101f; font-weight:600; }
.playlist-bar { display:flex; align-items:center; justify-content:space-between; gap:6px; position:sticky; top:0; padding-bottom:4px; margin-bottom:4px; border-bottom:1px solid rgba(255,255,255,.08); background:rgba(7,10,30,.95); } .playlist-info { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-sub); font-size:11px; } .playlist-right-controls,.playlist-select-row,.playmode-row { display:flex; gap:6px; align-items:center; } .playlist-select-row select { border-radius:999px; background:rgba(5,7,24,.85); border:1px solid rgba(255,255,255,.2); color:#fff; padding:3px 8px; font-size:11px; }
.playmode-btn { border:0; min-width:44px; height:24px; padding:0 8px; border-radius:999px; background:rgba(0,0,0,.35); color:var(--text-sub); cursor:pointer; font-size:10px; font-weight:700; letter-spacing:.03em; } .playmode-btn.active { background:rgba(110,190,255,.95); color:#02101f; }
.track-item { display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:6px; padding:6px 8px; margin-bottom:4px; border-radius:10px; background:rgba(7,11,34,.86); } .track-item.playing { box-shadow:0 0 12px rgba(245,200,76,.6); border:1px solid rgba(245,200,76,.6); } .track-index { width:24px; text-align:right; color:var(--text-sub); } .track-meta-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .track-meta-sub { display:flex; justify-content:space-between; color:var(--text-sub); font-size:10px; } .track-actions { display:flex; gap:4px; } .track-actions .btn-icon { width:24px; height:24px; }
.modal-backdrop { position:fixed; inset:0; z-index:1200; display:flex; justify-content:center; align-items:center; background:rgba(2,4,10,.58); } .modal { width:min(420px,calc(100vw - 28px)); background:rgba(8,10,30,.95); border:1px solid rgba(255,255,255,.16); border-radius:14px; padding:14px; } .modal-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; } .modal-close-btn { border:0; background:transparent; color:var(--text-sub); cursor:pointer; } .modal-desc { margin:0 0 8px; color:var(--text-sub); font-size:12px; } .modal input { width:100%; border-radius:10px; border:1px solid rgba(255,255,255,.2); background:rgba(5,7,22,.8); color:#fff; padding:8px 10px; } .modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; } .shortcut-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; } .shortcut-card { border:1px solid rgba(255,255,255,.12); border-radius:10px; padding:8px; font-size:11px; color:var(--text-sub); }
.toast { position:fixed; left:50%; bottom:18px; transform:translateX(-50%); z-index:1500; padding:8px 14px; border-radius:999px; background:rgba(8,10,26,.96); border:1px solid rgba(255,255,255,.15); font-size:11px; opacity:0; pointer-events:none; transition:opacity .2s ease, transform .2s ease; } .toast.show { opacity:1; transform:translateX(-50%) translateY(-4px); }
:global(.ripple-circle),:global(.ripple-circle-inner) { position:absolute; border-radius:50%; pointer-events:none; transform:translate(-50%,-50%) scale(0); opacity:.9; z-index:20; } :global(.ripple-circle) { border:2px solid rgba(255,223,140,.85); background:radial-gradient(circle,rgba(255,250,220,.45),rgba(255,223,140,0)); animation:rippleOuter .75s cubic-bezier(.22,.61,.36,1) forwards; } :global(.ripple-circle-inner) { border:1px solid rgba(130,196,255,.9); background:radial-gradient(circle,rgba(255,255,255,.35),rgba(102,196,255,0)); animation:rippleInner .75s cubic-bezier(.22,.61,.36,1) forwards; }
@keyframes rippleOuter { to { transform:translate(-50%,-50%) scale(2.4); opacity:0; } } @keyframes rippleInner { to { transform:translate(-50%,-50%) scale(1.8); opacity:0; } }
@media (max-width:1180px) { .layout { grid-template-columns:1fr 1fr; grid-template-areas:\"search player\" \"playlist playlist\"; } .search-panel { grid-area:search; } .player-panel { grid-area:player; } .playlist-panel { grid-area:playlist; } }
@media (max-width:920px) { .app { min-height:calc(100vh - 32px); height:auto; overflow-y:auto; } .layout { grid-template-columns:1fr; grid-template-areas:\"search\" \"player\" \"playlist\"; } .shortcut-hint { display:none; } .player-top { flex-direction:column; } .cover-wrapper { width:100%; height:190px; } }
</style>
