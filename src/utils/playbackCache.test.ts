import { describe, expect, it, vi } from "vitest";
import type { Track } from "../types/music";

const { invokeMock, convertFileSrcMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  convertFileSrcMock: vi.fn((path: string) => `asset://${path}`),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
  convertFileSrc: convertFileSrcMock,
}));

import { buildAudioCacheKey, ensureAudioCache, resolveCachedAudioSource } from "./playbackCache";

function createTrack(overrides: Partial<Track> = {}): Track {
  return {
    uid: "track-1",
    source: "migu",
    displayIndex: 1,
    keyword: "jay",
    title: "Song",
    artist: "Artist",
    album: "",
    cover: null,
    audioUrl: "https://a.test/song.mp3",
    lrc: null,
    lrcUrl: null,
    detailsLoaded: true,
    quality: "320k",
    qualityLabel: "320K",
    ...overrides,
  };
}

describe("playbackCache utils", () => {
  it("builds a stable cache key from track identity", () => {
    expect(buildAudioCacheKey(createTrack())).toBe("track-1|migu|320k|https://a.test/song.mp3");
  });

  it("returns converted path when disk cache hits", async () => {
    invokeMock.mockResolvedValueOnce({ hit: true, path: "D:/cache/audio/1.mp3" });

    const sourceUrl = await resolveCachedAudioSource("D:/cache", createTrack());

    expect(invokeMock).toHaveBeenCalledWith("resolve_cached_audio", {
      cacheDir: "D:/cache",
      key: "track-1|migu|320k|https://a.test/song.mp3",
    });
    expect(sourceUrl).toBe("asset://D:/cache/audio/1.mp3");
  });

  it("returns ensured cached path and cache-hit flag", async () => {
    invokeMock.mockResolvedValueOnce({ path: "D:/cache/audio/1.mp3", cacheHit: false });

    const result = await ensureAudioCache("D:/cache", createTrack(), 512);

    expect(invokeMock).toHaveBeenCalledWith("ensure_audio_cache", {
      cacheDir: "D:/cache",
      key: "track-1|migu|320k|https://a.test/song.mp3",
      url: "https://a.test/song.mp3",
      maxBytes: 536870912,
    });
    expect(result).toEqual({
      sourceUrl: "asset://D:/cache/audio/1.mp3",
      cacheHit: false,
    });
  });
});
