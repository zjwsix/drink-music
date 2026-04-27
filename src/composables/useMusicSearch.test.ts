import { describe, expect, it, vi } from "vitest";
import { useMusicSearch } from "./useMusicSearch";

vi.mock("../services/musicApi", () => ({
  searchMiguTracks: vi.fn(),
  searchNeteaseTracks: vi.fn(),
  searchQQTracks: vi.fn(),
  searchKuwoTracks: vi.fn(),
}));

import { searchKuwoTracks, searchMiguTracks, searchNeteaseTracks, searchQQTracks } from "../services/musicApi";

function createTrack(uid: string, source: "migu" | "netease" | "qq" | "kuwo", displayIndex: number) {
  return {
    uid,
    source,
    displayIndex,
    keyword: "jay",
    title: uid,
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

describe("useMusicSearch", () => {
  it("rejects empty keyword and no-source states", async () => {
    const toasts: string[] = [];
    const search = useMusicSearch({
      t: (key) => key,
      showToast: (message) => {
        toasts.push(message);
      },
    });

    expect(await search.submitSearch()).toBe(0);
    expect(toasts).toEqual(["toastNeedKeyword"]);

    search.searchKeyword.value = "jay";
    search.enabledSources.migu = false;
    search.enabledSources.netease = false;
    search.enabledSources.qq = false;
    search.enabledSources.kuwo = false;

    expect(await search.submitSearch()).toBe(0);
    expect(toasts.at(-1)).toBe("searchStatusNoSource");
  });

  it("deduplicates search results and interleaves by source", async () => {
    vi.mocked(searchMiguTracks).mockResolvedValue([createTrack("shared", "migu", 1), createTrack("migu-2", "migu", 2)]);
    vi.mocked(searchNeteaseTracks).mockResolvedValue([createTrack("netease-1", "netease", 1)]);
    vi.mocked(searchQQTracks).mockResolvedValue([createTrack("shared", "qq", 1), createTrack("qq-2", "qq", 2)]);
    vi.mocked(searchKuwoTracks).mockResolvedValue([]);

    const search = useMusicSearch({ t: (key) => key, showToast: vi.fn() });
    search.searchKeyword.value = "jay";

    const added = await search.submitSearch();

    expect(added).toBe(4);
    expect(search.searchResults.value.map((item) => item.uid)).toEqual(["shared", "migu-2", "netease-1", "qq-2"]);
    expect(search.interleavedResults.value.map((item) => item.uid)).toEqual(["shared", "netease-1", "qq-2", "migu-2"]);
    expect(search.searchStatus.value).toBe("searchStatusDone");
  });

  it("marks no more results on load more when nothing new is returned", async () => {
    vi.mocked(searchMiguTracks).mockResolvedValue([]);
    vi.mocked(searchNeteaseTracks).mockResolvedValue([]);
    vi.mocked(searchQQTracks).mockResolvedValue([]);
    vi.mocked(searchKuwoTracks).mockResolvedValue([]);

    const toasts: string[] = [];
    const search = useMusicSearch({
      t: (key) => key,
      showToast: (message) => {
        toasts.push(message);
      },
    });
    search.searchKeyword.value = "jay";

    await search.requestMoreResults();

    expect(search.noMoreResults.value).toBe(true);
    expect(search.perSourcePage.netease).toBe(2);
    expect(search.perSourceCurrentLimit.migu).toBe(20);
    expect(toasts.at(-1)).toBe("toastNoMore");
  });
});
