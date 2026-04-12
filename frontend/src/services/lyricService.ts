export type LyricLine = {
  timeSec: number;
  text: string;
};

export type LyricLoadResult = {
  status: "ready" | "empty" | "error";
  source: string;
  lines: LyricLine[];
  message: string;
};

type LyricInput = {
  download_url?: string;
  raw?: Record<string, unknown>;
};

const LYRIC_TEXT_KEYS = ["lyric", "lyrics", "lrc", "lyric_text", "lrc_text", "klyric", "lyricContent", "lrcContent"];
const LYRIC_URL_KEYS = ["lyric_url", "lyrics_url", "lrc_url", "lyricUrl", "lrcUrl"];
const FLAC_LYRIC_KEYS = ["LYRICS", "LYRIC", "LRC", "SYNCEDLYRICS", "UNSYNCEDLYRICS", "LYRICS_ZH", "LYRICS_CN"];

function toText(val: unknown): string {
  if (typeof val !== "string") return "";
  return val.trim();
}

function pickString(raw: Record<string, unknown> | undefined, keys: string[]): string {
  if (!raw) return "";
  for (const key of keys) {
    const v = toText(raw[key]);
    if (v) return v;
  }
  return "";
}

function parseTimeTag(tag: string): number {
  const m = tag.match(/^(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return NaN;
  const min = Number(m[1]);
  const sec = Number(m[2]);
  const fracRaw = m[3] || "";
  if (!Number.isFinite(min) || !Number.isFinite(sec)) return NaN;
  const frac = fracRaw ? Number(`0.${fracRaw.padEnd(3, "0")}`) : 0;
  return min * 60 + sec + frac;
}

export function parseLrc(text: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const tags = [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    if (!tags.length) continue;
    const lyricText = line.replace(/\[[^\]]+\]/g, "").trim();
    if (!lyricText) continue;
    for (const tag of tags) {
      const t = parseTimeTag(tag);
      if (!Number.isFinite(t)) continue;
      lines.push({ timeSec: t, text: lyricText });
    }
  }
  lines.sort((a, b) => a.timeSec - b.timeSec);
  return lines;
}

function uniqueLines(lines: LyricLine[]): LyricLine[] {
  const seen = new Set<string>();
  const out: LyricLine[] = [];
  for (const l of lines) {
    const key = `${l.timeSec.toFixed(3)}::${l.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l);
  }
  return out;
}

function candidateLrcUrls(audioUrl: string): string[] {
  const trimmed = audioUrl.trim();
  if (!trimmed) return [];
  const urls = new Set<string>();
  const noQuery = trimmed.split("?")[0];
  const hasExt = /\.[a-zA-Z0-9]{2,5}$/.test(noQuery);
  if (hasExt) {
    urls.add(trimmed.replace(/(\.[a-zA-Z0-9]{2,5})(\?.*)?$/, ".lrc$2"));
  }
  urls.add(`${trimmed}${trimmed.includes("?") ? "&" : "?"}format=lrc`);
  return [...urls];
}

async function fetchText(url: string): Promise<string> {
  const c = new AbortController();
  const timer = window.setTimeout(() => c.abort(), 6000);
  try {
    const resp = await fetch(url, { signal: c.signal, cache: "no-store" });
    if (!resp.ok) return "";
    return (await resp.text()).trim();
  } catch {
    return "";
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const c = new AbortController();
  const timer = window.setTimeout(() => c.abort(), 8000);
  try {
    const resp = await fetch(url, {
      signal: c.signal,
      cache: "no-store",
      headers: {
        Range: "bytes=0-262143",
      },
    });
    if (!resp.ok) return new Uint8Array();
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return new Uint8Array();
  } finally {
    window.clearTimeout(timer);
  }
}

function startsWithFlac(data: Uint8Array, offset: number): boolean {
  return (
    data.length >= offset + 4 &&
    data[offset] === 0x66 &&
    data[offset + 1] === 0x4c &&
    data[offset + 2] === 0x61 &&
    data[offset + 3] === 0x43
  );
}

function findFlacMarker(data: Uint8Array): number {
  if (startsWithFlac(data, 0)) return 0;
  // tolerate optional leading id3 bytes in malformed files
  for (let i = 0; i <= Math.min(data.length - 4, 16384); i += 1) {
    if (startsWithFlac(data, i)) return i;
  }
  return -1;
}

function readU32LE(data: Uint8Array, offset: number): number {
  if (offset + 4 > data.length) return -1;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getUint32(offset, true);
}

function decodeUtf8(data: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(data);
  } catch {
    return "";
  }
}

function extractFlacVorbisComments(data: Uint8Array): Record<string, string> {
  const comments: Record<string, string> = {};
  const marker = findFlacMarker(data);
  if (marker < 0) return comments;

  let offset = marker + 4;
  while (offset + 4 <= data.length) {
    const header = data[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = (data[offset + 1] << 16) | (data[offset + 2] << 8) | data[offset + 3];
    offset += 4;
    if (offset + blockLen > data.length) break;

    if (blockType === 4) {
      let p = offset;
      const vendorLen = readU32LE(data, p);
      if (vendorLen < 0) break;
      p += 4 + vendorLen;
      const count = readU32LE(data, p);
      if (count < 0) break;
      p += 4;
      for (let i = 0; i < count; i += 1) {
        const len = readU32LE(data, p);
        if (len < 0) break;
        p += 4;
        if (p + len > offset + blockLen) break;
        const entry = decodeUtf8(data.slice(p, p + len));
        p += len;
        const eq = entry.indexOf("=");
        if (eq <= 0) continue;
        const key = entry.slice(0, eq).trim().toUpperCase();
        const val = entry.slice(eq + 1).trim();
        if (key && val && comments[key] === undefined) {
          comments[key] = val;
        }
      }
    }

    offset += blockLen;
    if (isLast) break;
  }
  return comments;
}

function normalizeLyricText(text: string): string {
  return text.replace(/\\n/g, "\n").replace(/\\r/g, "\r").trim();
}

async function loadFlacEmbeddedLyrics(audioUrl: string): Promise<LyricLine[]> {
  const data = await fetchBytes(audioUrl);
  if (!data.length) return [];
  const comments = extractFlacVorbisComments(data);
  for (const key of FLAC_LYRIC_KEYS) {
    const raw = comments[key];
    if (!raw) continue;
    const text = normalizeLyricText(raw);
    const lines = uniqueLines(parseLrc(text));
    if (lines.length) return lines;
  }
  return [];
}

export async function loadLyrics(input: LyricInput): Promise<LyricLoadResult> {
  const raw = input.raw;
  const inlineText = pickString(raw, LYRIC_TEXT_KEYS);
  if (inlineText) {
    const lines = uniqueLines(parseLrc(inlineText));
    if (lines.length) return { status: "ready", source: "raw", lines, message: "" };
  }

  const rawLyricUrl = pickString(raw, LYRIC_URL_KEYS);
  if (rawLyricUrl) {
    const text = await fetchText(rawLyricUrl);
    const lines = uniqueLines(parseLrc(text));
    if (lines.length) return { status: "ready", source: "raw_url", lines, message: "" };
  }

  const audioUrl = toText(input.download_url);
  if (!audioUrl) {
    return { status: "empty", source: "none", lines: [], message: "" };
  }

  for (const lrcUrl of candidateLrcUrls(audioUrl)) {
    const text = await fetchText(lrcUrl);
    const lines = uniqueLines(parseLrc(text));
    if (lines.length) return { status: "ready", source: "lrc_url", lines, message: "" };
  }

  const flacLines = await loadFlacEmbeddedLyrics(audioUrl);
  if (flacLines.length) {
    return { status: "ready", source: "flac_vorbis_comment", lines: flacLines, message: "" };
  }

  return { status: "empty", source: "none", lines: [], message: "" };
}
