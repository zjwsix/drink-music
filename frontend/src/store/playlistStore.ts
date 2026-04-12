import {
  Playlist,
  PlaylistTrack,
  playlistAddTrack,
  playlistCreate,
  playlistDelete,
  playlistList,
  playlistMoveTrack,
  playlistRemoveTrack,
  playlistRename,
  playlistTracks,
} from "../api/tauriApi";
import { emitStoreChanged } from "./events";

function errMessage(e: any): string {
  const code = e?.code || e?.payload?.code || "";
  if (code === "PLAYLIST_TRACK_DUPLICATED") return "该歌曲已在歌单中";
  if (code === "PLAYLIST_INVALID_PARAM") return "歌单名称不合法（1-64字符）";
  if (code === "PLAYLIST_NAME_CONFLICT") return "歌单名称已存在";
  if (code === "PLAYLIST_NOT_FOUND") return "歌单不存在";
  return String(e?.message || e || "操作失败");
}

export const playlistStore = {
  playlists: [] as Playlist[],
  selectedPlaylistId: "" as string,
  tracks: [] as PlaylistTrack[],
  loading: false,
  error: "",
  toast: "",
  toastTimer: null as number | null,

  notify() {
    emitStoreChanged();
  },

  setToast(text: string) {
    this.toast = text;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast = "";
      this.notify();
    }, 1800);
  },

  async init() {
    this.loading = true;
    this.error = "";
    this.notify();
    try {
      this.playlists = await playlistList();
      if (!this.playlists.length) {
        const created = await playlistCreate("我喜欢的");
        this.playlists = [created];
      }
      if (!this.selectedPlaylistId) this.selectedPlaylistId = this.playlists[0]?.id || "";
      await this.loadTracks(this.selectedPlaylistId);
    } catch (e: any) {
      this.error = errMessage(e);
    } finally {
      this.loading = false;
      this.notify();
    }
  },

  async loadTracks(playlistId: string) {
    if (!playlistId) {
      this.tracks = [];
      this.notify();
      return;
    }
    try {
      this.tracks = await playlistTracks(playlistId);
    } catch (e: any) {
      this.error = errMessage(e);
    }
    this.notify();
  },

  async selectPlaylist(playlistId: string) {
    this.selectedPlaylistId = playlistId;
    this.notify();
    await this.loadTracks(playlistId);
  },

  async createPlaylist(name: string) {
    try {
      const p = await playlistCreate(name);
      this.playlists = [p, ...this.playlists];
      this.selectedPlaylistId = p.id;
      await this.loadTracks(p.id);
      this.setToast(`已创建歌单「${p.name}」`);
    } catch (e: any) {
      this.error = errMessage(e);
      this.setToast(this.error);
      this.notify();
    }
  },

  async renameSelected(name: string) {
    if (!this.selectedPlaylistId) return;
    try {
      const updated = await playlistRename(this.selectedPlaylistId, name);
      this.playlists = this.playlists.map((p) => (p.id === updated.id ? { ...p, name: updated.name, updated_at: updated.updated_at } : p));
      this.setToast(`歌单已重命名为「${updated.name}」`);
      this.notify();
    } catch (e: any) {
      this.error = errMessage(e);
      this.setToast(this.error);
      this.notify();
    }
  },

  async deleteSelected() {
    if (!this.selectedPlaylistId) return;
    if (this.playlists.length <= 1) {
      this.setToast("至少保留一个歌单");
      return;
    }
    const target = this.playlists.find((p) => p.id === this.selectedPlaylistId);
    if (!target) return;
    try {
      await playlistDelete(target.id);
      this.playlists = this.playlists.filter((p) => p.id !== target.id);
      this.selectedPlaylistId = this.playlists[0]?.id || "";
      await this.loadTracks(this.selectedPlaylistId);
      this.setToast(`已删除歌单「${target.name}」`);
    } catch (e: any) {
      this.error = errMessage(e);
      this.setToast(this.error);
      this.notify();
    }
  },

  async addTrackToPlaylist(playlistId: string, item: any) {
    try {
      await playlistAddTrack(playlistId, item);
      const p = this.playlists.find((x) => x.id === playlistId);
      const song = String(item?.song_name || "歌曲");
      if (p) this.setToast(`已将《${song}》添加到歌单「${p.name}」`);
      if (playlistId === this.selectedPlaylistId) await this.loadTracks(playlistId);
      else this.notify();
      return { ok: true };
    } catch (e: any) {
      const msg = errMessage(e);
      this.error = msg;
      this.setToast(msg);
      this.notify();
      return { ok: false, message: msg };
    }
  },

  async removeTrackFromSelected(trackUid: string) {
    if (!this.selectedPlaylistId) return;
    try {
      const resp = await playlistRemoveTrack(this.selectedPlaylistId, trackUid);
      if (resp.removed) {
        await this.loadTracks(this.selectedPlaylistId);
        this.setToast("已从歌单移除");
      } else {
        this.setToast("歌曲不存在或已移除");
      }
    } catch (e: any) {
      const msg = errMessage(e);
      this.error = msg;
      this.setToast(msg);
      this.notify();
    }
  },

  async moveTrackInSelected(trackUid: string, toIndex: number) {
    if (!this.selectedPlaylistId) return;
    try {
      const resp = await playlistMoveTrack(this.selectedPlaylistId, trackUid, toIndex);
      if (resp.moved) await this.loadTracks(this.selectedPlaylistId);
    } catch (e: any) {
      const msg = errMessage(e);
      this.error = msg;
      this.setToast(msg);
      this.notify();
    }
  },
};
