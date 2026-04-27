import { describe, expect, it, vi } from "vitest";
import { LS } from "../constants/storage";
import type { Track } from "../types/music";
import { useDownloadHistory } from "./useDownloadHistory";

function createTrack(index: number): Track {
  return {
    uid: `track-${index}`,
    source: "migu",
    displayIndex: index,
    keyword: "k",
    title: `Song ${index}`,
    artist: `Artist ${index}`,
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

describe("useDownloadHistory", () => {
  it("creates records and caps history length", () => {
    const history = useDownloadHistory();
    const nowSpy = vi.spyOn(Date, "now");

    for (let i = 0; i < 55; i += 1) {
      nowSpy.mockReturnValueOnce(1000 + i);
      history.createRecord(createTrack(i));
    }

    expect(history.records.value).toHaveLength(50);
    expect(history.records.value[0].trackUid).toBe("track-54");
    expect(history.records.value.at(-1)?.trackUid).toBe("track-5");
  });

  it("updates and filters active downloads", () => {
    const history = useDownloadHistory();
    vi.spyOn(Date, "now").mockReturnValue(1000);
    const preparingId = history.createRecord(createTrack(1));
    const finishedId = history.createRecord(createTrack(2));

    vi.spyOn(Date, "now").mockReturnValue(2000);
    history.updateRecord(preparingId, { status: "downloading", progress: 42 });
    history.updateRecord(finishedId, { status: "success", progress: 100, savedPath: "D:/music/song.mp3" });

    expect(history.activeDownloads.value.map((item) => item.id)).toEqual([preparingId]);
    expect(history.records.value.find((item) => item.id === finishedId)).toMatchObject({
      status: "success",
      progress: 100,
      savedPath: "D:/music/song.mp3",
      updatedAt: 2000,
    });

    history.clearCompleted();
    expect(history.records.value.map((item) => item.id)).toEqual([preparingId]);
  });

  it("loads and normalizes persisted history", () => {
    localStorage.setItem(
      LS.downloadHistory,
      JSON.stringify([
        { id: "ok", trackUid: "1", title: "Song", artist: "Artist", source: "qq", status: "failed", progress: "5" },
        { id: "bad", status: "unknown" },
      ]),
    );

    const history = useDownloadHistory();
    history.load();

    expect(history.records.value).toHaveLength(1);
    expect(history.records.value[0]).toMatchObject({
      id: "ok",
      source: "qq",
      status: "failed",
      progress: 5,
    });
  });

  it("detects tracks that are already downloading", () => {
    const history = useDownloadHistory();
    vi.spyOn(Date, "now").mockReturnValue(1000);
    const track = createTrack(3);
    const recordId = history.createRecord(track);

    expect(history.findActiveRecordByTrackUid(track.uid)?.id).toBe(recordId);
    expect(history.isTrackDownloading(track)).toBe(true);

    history.updateRecord(recordId, { status: "success", progress: 100 });

    expect(history.findActiveRecordByTrackUid(track.uid)).toBeNull();
    expect(history.isTrackDownloading(track)).toBe(false);
  });
});
