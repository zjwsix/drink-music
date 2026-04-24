/**
 * 音乐工具模块：提供时间格式化、歌词解析、音质推断和数据归一化等纯函数。
 */
import type { LyricLine, Source, Track } from "../types/music";

export function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function inferQualityFromUrl(url: string | null) {
  if (!url) return { tag: null, label: null };
  const ext = (url.split("?")[0].match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
  if (["flac", "wav", "ape", "alac", "aiff"].includes(ext)) return { tag: "lossless", label: "LOSSLESS" };
  return { tag: "320k", label: "320K" };
}

export function buildAudioCandidates(url: string | null) {
  if (!url) return [];
  const set = new Set<string>();
  const raw = url.trim();
  const push = (u: string) => {
    if (u) set.add(u);
  };

  push(raw);
  try {
    push(decodeURIComponent(raw));
  } catch {}
  if (/^http:\/\//i.test(raw)) push(raw.replace(/^http:\/\//i, "https://"));

  return Array.from(set);
}

export async function tryStartAudio(audio: HTMLAudioElement, urls: string[]) {
  if (!urls.length) return false;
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

export function parseLRC(txt: string | null): LyricLine[] {
  if (!txt) return [];
  const reg = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/;
  const out: LyricLine[] = [];
  for (const line of txt.split(/\r?\n/)) {
    const m = reg.exec(line);
    if (!m) continue;
    const min = Number(m[1]);
    const sec = Number(m[2]);
    const ms = Number((m[3] || "0").padEnd(3, "0"));
    const text = line.replace(reg, "").trim();
    out.push({ time: min * 60 + sec + ms / 1000, text });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

export function interleaveTracks(searchResults: Track[]) {
  const grouped: Record<Source, Track[]> = { migu: [], netease: [], qq: [], kuwo: [] };
  for (const tr of searchResults) grouped[tr.source].push(tr);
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

export function normalizeTrack(raw: any): Track {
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
