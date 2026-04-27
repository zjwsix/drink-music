import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { LS } from "../constants/storage";
import type { Track } from "../types/music";
import { useLibrary } from "./useLibrary";

function createTrack(uid: string): Track {
  return {
    uid,
    source: "migu",
    displayIndex: 1,
    keyword: "k",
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

function createLibrary() {
  const toasts: string[] = [];
  const library = useLibrary({
    t: (key) => key,
    showToast: (message) => {
      toasts.push(message);
    },
    interleavedResults: ref([]),
  });

  return { library, toasts };
}

describe("useLibrary", () => {
  it("loads persisted collections and normalizes invalid tracks", () => {
    localStorage.setItem(LS.favorites, JSON.stringify([{ uid: "fav-1", source: "qq", title: "Fav" }, {}]));
    localStorage.setItem(
      LS.playlists,
      JSON.stringify([
        { id: "pl-1", name: "List 1", tracks: [{ uid: "track-1", source: "kuwo", title: "Song 1" }, {}] },
        { id: "", name: "bad", tracks: [] },
      ]),
    );

    const { library } = createLibrary();
    library.loadCollections();

    expect(library.favorites.value).toHaveLength(1);
    expect(library.playlists.value).toHaveLength(1);
    expect(library.selectedPlaylistId.value).toBe("pl-1");
    expect(library.playlists.value[0].tracks).toHaveLength(1);
  });

  it("toggles favorites and persists them", () => {
    const { library, toasts } = createLibrary();
    const track = createTrack("fav-1");

    library.toggleFavoriteTrack(track);
    expect(library.isFavorite(track)).toBe(true);
    expect(toasts.at(-1)).toBe("toastAddedFavorite");

    library.toggleFavoriteTrack(track);
    expect(library.isFavorite(track)).toBe(false);
    expect(toasts.at(-1)).toBe("toastRemovedFavorite");
  });

  it("adds current track to selected playlist and prevents duplicates", () => {
    const { library, toasts } = createLibrary();
    vi.spyOn(Date, "now").mockReturnValue(1000);
    vi.spyOn(Math, "random").mockReturnValue(0.5);

    library.playlistNameInput.value = "Daily";
    library.createPlaylist();

    const track = createTrack("song-1");
    library.addCurrentToPlaylist(track);
    library.addCurrentToPlaylist(track);

    expect(library.playlists.value[0].tracks.map((item) => item.uid)).toEqual(["song-1"]);
    expect(toasts.slice(-2)).toEqual(["toastAddedToPlaylist", "toastAlreadyInList"]);
  });

  it("creates playlist with fallback name", () => {
    const { library } = createLibrary();
    vi.spyOn(Date, "now").mockReturnValue(2000);
    vi.spyOn(Math, "random").mockReturnValue(0.25);

    library.createPlaylist();

    expect(library.playlists.value[0]).toMatchObject({
      id: expect.stringContaining("pl-2000-"),
      name: "Untitled Playlist",
    });
    expect(library.selectedPlaylistId.value).toBe(library.playlists.value[0].id);
  });
});
