/**
 * 音源服务模块：封装多平台搜索与详情接口，并统一映射为 Track 结构。
 */
import type { Track } from "../types/music";
import { inferQualityFromUrl } from "../utils/music";

export async function searchMiguTracks(kw: string, limit: number): Promise<Track[]> {
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(kw)}&n=&num=${encodeURIComponent(limit)}&type=json`;
  const json = await (await fetch(url)).json();
  if (json.code !== 200 || !Array.isArray(json.data)) return [];

  return json.data.map((it: any) => ({
    uid: `migu-${kw}-${it.n}-${it.title}-${it.singer}`,
    source: "migu",
    displayIndex: it.n || 0,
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
  }));
}

export async function searchNeteaseTracks(kw: string, page: number, num: number): Promise<Track[]> {
  const url = `https://api.vkeys.cn/v2/music/netease?word=${encodeURIComponent(kw)}&page=${encodeURIComponent(page)}&num=${encodeURIComponent(num)}`;
  const json = await (await fetch(url)).json();
  if (json.code !== 200 || !Array.isArray(json.data)) return [];

  return json.data
    .map((it: any, idx: number) => {
      const songId = String(it.id || "");
      if (!songId) return null;
      return {
        uid: `netease-${songId}`,
        source: "netease" as const,
        displayIndex: (Math.max(1, page) - 1) * Math.max(1, num) + idx + 1,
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
    })
    .filter(Boolean) as Track[];
}

export async function searchQQTracks(kw: string, limit: number): Promise<Track[]> {
  const url = `https://tang.api.s01s.cn/music_open_api.php?msg=${encodeURIComponent(kw)}&type=json`;
  const json = await (await fetch(url)).json();
  const data = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];

  return data
    .slice(0, limit || data.length)
    .map((it: any, idx: number) => {
      const mid = String(it.song_mid || "");
      if (!mid) return null;
      return {
        uid: `qq-${mid}`,
        source: "qq" as const,
        displayIndex: idx + 1,
        keyword: kw,
        qqSearchKey: kw,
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
      };
    })
    .filter(Boolean) as Track[];
}

export async function searchKuwoTracks(kw: string, limit: number): Promise<Track[]> {
  const url = `https://kw-api.cenguigui.cn/?name=${encodeURIComponent(kw)}&page=1&limit=${encodeURIComponent(limit)}`;
  const json = await (await fetch(url)).json();
  if (json.code !== 200 || !Array.isArray(json.data)) return [];

  return json.data
    .map((it: any, idx: number) => {
      const rid = String(it.rid || "");
      if (!rid) return null;
      return {
        uid: `kuwo-${rid}`,
        source: "kuwo" as const,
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
    })
    .filter(Boolean) as Track[];
}

export async function applyMiguDetails(track: Track, requestNum: number) {
  const url = `https://api.xcvts.cn/api/music/migu?gm=${encodeURIComponent(track.keyword)}&n=${encodeURIComponent(track.displayIndex || 1)}&num=${encodeURIComponent(requestNum)}&type=json`;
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
  if (track.lrcUrl && !track.lrc) {
    try {
      track.lrc = await (await fetch(track.lrcUrl)).text();
    } catch {}
  }
  track.detailsLoaded = true;
}

export async function applyNeteaseDetails(track: Track) {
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

export async function applyQQDetails(track: Track) {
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

export async function applyKuwoDetails(track: Track) {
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
