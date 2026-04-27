import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Track } from "../types/music";
import { useAppInteractions } from "./useAppInteractions";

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

describe("useAppInteractions", () => {
  it("does not restart the same search result track", async () => {
    const track = createTrack(1);
    const playFromList = vi.fn(async () => {});
    const interactions = useAppInteractions({
      searchKeyword: ref(""),
      perSourceLimit: ref(10),
      enabledSources: { migu: true, netease: true, qq: true, kuwo: true },
      volume: ref(0.5),
      selectedPlaylistId: ref(""),
      playlistNameInput: ref(""),
      interleavedResults: ref([track]),
      createPlaylist: vi.fn(),
      playlistModalVisible: ref(false),
      persistPreferences: vi.fn(),
      audioRef: ref(null),
      toggleFavoriteCurrent: vi.fn(),
      currentTrack: ref(track),
      toggleFavoriteTrack: vi.fn(),
      playFromList,
      addCurrentToPlaylist: vi.fn(),
    });

    await interactions.playSearchResult(0);

    expect(playFromList).not.toHaveBeenCalled();
  });

  it("does not restart the same playlist track", async () => {
    const track = createTrack(2);
    const playFromList = vi.fn(async () => {});
    const interactions = useAppInteractions({
      searchKeyword: ref(""),
      perSourceLimit: ref(10),
      enabledSources: { migu: true, netease: true, qq: true, kuwo: true },
      volume: ref(0.5),
      selectedPlaylistId: ref("playlist-1"),
      playlistNameInput: ref(""),
      interleavedResults: ref([]),
      createPlaylist: vi.fn(),
      playlistModalVisible: ref(false),
      persistPreferences: vi.fn(),
      audioRef: ref(null),
      toggleFavoriteCurrent: vi.fn(),
      currentTrack: ref(track),
      toggleFavoriteTrack: vi.fn(),
      playFromList,
      addCurrentToPlaylist: vi.fn(),
    });

    await interactions.playPlaylistTrack("favorites", 0, "", track);

    expect(playFromList).not.toHaveBeenCalled();
  });
});
