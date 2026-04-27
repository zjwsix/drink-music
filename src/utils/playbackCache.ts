import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { Track } from "../types/music";

interface AudioCacheLookupResult {
  hit: boolean;
  path: string | null;
}

interface EnsureAudioCacheResult {
  path: string;
  cacheHit: boolean;
}

export function buildAudioCacheKey(track: Track) {
  return [
    track.uid,
    track.source,
    track.quality || "",
    track.audioUrl || "",
  ].join("|");
}

export async function resolveCachedAudioSource(cacheDir: string, track: Track): Promise<string | null> {
  if (!track.audioUrl) return null;

  try {
    const result = await invoke<AudioCacheLookupResult>("resolve_cached_audio", {
      cacheDir: cacheDir || null,
      key: buildAudioCacheKey(track),
    });
    return result.hit && result.path ? convertFileSrc(result.path) : null;
  } catch (error) {
    console.warn("resolve cached audio failed", track.uid, error);
    return null;
  }
}

export async function ensureAudioCache(cacheDir: string, track: Track, cacheLimitMB: number): Promise<{ sourceUrl: string | null; cacheHit: boolean }> {
  if (!track.audioUrl || cacheLimitMB <= 0) {
    return { sourceUrl: null, cacheHit: false };
  }

  try {
    const result = await invoke<EnsureAudioCacheResult>("ensure_audio_cache", {
      cacheDir: cacheDir || null,
      key: buildAudioCacheKey(track),
      url: track.audioUrl,
      maxBytes: Math.max(0, Math.floor(cacheLimitMB * 1024 * 1024)),
    });
    return {
      sourceUrl: result.path ? convertFileSrc(result.path) : null,
      cacheHit: result.cacheHit,
    };
  } catch (error) {
    console.warn("ensure audio cache failed", track.uid, error);
    return { sourceUrl: null, cacheHit: false };
  }
}
