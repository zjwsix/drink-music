import { describe, expect, it } from "vitest";
import { buildAudioCandidates, formatTime, inferQualityFromUrl, interleaveTracks, normalizeTrack, parseLRC } from "./music";
import type { Track } from "../types/music";

function createTrack(source: Track["source"], displayIndex: number, uid = `${source}-${displayIndex}`): Track {
  return {
    uid,
    source,
    displayIndex,
    keyword: "k",
    title: `${source}-${displayIndex}`,
    artist: "artist",
    album: "",
    cover: null,
    audioUrl: null,
    lrc: null,
    lrcUrl: null,
    detailsLoaded: false,
    quality: null,
    qualityLabel: null,
  };
}

describe("music utils", () => {
  it("formats invalid and normal durations", () => {
    expect(formatTime(-1)).toBe("00:00");
    expect(formatTime(125)).toBe("02:05");
  });

  it("infers quality from extension", () => {
    expect(inferQualityFromUrl("https://a/b/test.flac")).toEqual({ tag: "lossless", label: "LOSSLESS" });
    expect(inferQualityFromUrl("https://a/b/test.mp3")).toEqual({ tag: "320k", label: "320K" });
    expect(inferQualityFromUrl(null)).toEqual({ tag: null, label: null });
  });

  it("builds unique audio candidate list", () => {
    expect(buildAudioCandidates("http://a.test/song%20name.mp3")).toEqual([
      "http://a.test/song%20name.mp3",
      "http://a.test/song name.mp3",
      "https://a.test/song%20name.mp3",
    ]);
  });

  it("parses and sorts lrc lines", () => {
    expect(parseLRC("[00:12.5]line 2\n[00:02.050]line 1")).toEqual([
      { time: 2.05, text: "line 1" },
      { time: 12.5, text: "line 2" },
    ]);
  });

  it("interleaves by source order and display index", () => {
    const result = interleaveTracks([
      createTrack("qq", 2),
      createTrack("migu", 2),
      createTrack("netease", 1),
      createTrack("migu", 1),
      createTrack("qq", 1),
    ]);

    expect(result.map((item) => item.uid)).toEqual(["migu-1", "netease-1", "qq-1", "migu-2", "qq-2"]);
  });

  it("normalizes track fields safely", () => {
    expect(
      normalizeTrack({
        uid: 123,
        source: "kuwo",
        displayIndex: "4",
        title: "Song",
        audioUrl: "https://a.test/song.mp3",
      }),
    ).toMatchObject({
      uid: "123",
      source: "kuwo",
      displayIndex: 4,
      title: "Song",
      audioUrl: "https://a.test/song.mp3",
      detailsLoaded: false,
    });
  });
});
