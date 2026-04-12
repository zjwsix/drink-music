import React from "react";
import { Playlist, PlaylistTrack } from "../api/tauriApi";

type Props = {
  playlists: Playlist[];
  selectedPlaylistId: string;
  tracks: PlaylistTrack[];
  loading?: boolean;
  error?: string;
  onSelect: (playlistId: string) => void;
  onCreate: () => void;
  onRename: () => void;
  onDelete: () => void;
  onRemoveTrack: (trackUid: string) => void;
  onMoveTrack: (trackUid: string, toIndex: number) => void;
  onPlayTrack: (track: any) => void;
};

export function PlaylistPanel({
  playlists,
  selectedPlaylistId,
  tracks,
  loading = false,
  error = "",
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onRemoveTrack,
  onMoveTrack,
  onPlayTrack,
}: Props) {
  const [draggingUid, setDraggingUid] = React.useState("");

  return (
    <section
      style={{
        border: "1px solid #d8dde5",
        borderRadius: 12,
        background: "#fff",
        padding: 12,
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 8 }}>歌单</div>
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
        <button onClick={onCreate}>新建歌单</button>
        <button onClick={onRename} style={{ borderColor: "#c7d2fe", background: "#eef2ff", color: "#1e3a8a" }}>
          重命名
        </button>
        <button onClick={onDelete} style={{ borderColor: "#d97706", background: "#ffedd5", color: "#9a3412" }}>
          删除
        </button>
      </div>
      {loading ? <div style={{ fontSize: 12, color: "#6b7280" }}>加载中...</div> : null}
      {error ? <div style={{ marginBottom: 8, fontSize: 12, color: "#b42318" }}>{error}</div> : null}

      <div style={{ display: "grid", gap: 6 }}>
        {playlists.map((p) => {
          const active = p.id === selectedPlaylistId;
          return (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              style={{
                border: active ? "1px solid #93c5fd" : "1px solid #d8dde5",
                background: active ? "#eff6ff" : "#f8fafc",
                color: active ? "#1e3a8a" : "#1f2937",
                borderRadius: 8,
                padding: "8px 10px",
                textAlign: "left",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{p.name}</span>
              <span style={{ fontSize: 12, opacity: 0.8 }}>{active ? `${tracks.length} 首` : ""}</span>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 10, borderTop: "1px dashed #d8dde5", paddingTop: 8 }}>
        <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 6 }}>当前歌单歌曲</div>
        <div style={{ maxHeight: 200, overflow: "auto", fontSize: 12 }}>
          {!tracks.length ? (
            <div style={{ color: "#6b7280" }}>暂无歌曲</div>
          ) : (
            tracks.map((t, idx) => {
              const item = t.track_json || {};
              const title = String(item.song_name || "-");
              const singer = String(item.singers || "-");
              return (
                <div
                  key={t.id}
                  draggable
                  onDoubleClick={() => onPlayTrack(item)}
                  onDragStart={() => setDraggingUid(t.track_uid)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggingUid) return;
                    onMoveTrack(draggingUid, idx);
                    setDraggingUid("");
                  }}
                  onDragEnd={() => setDraggingUid("")}
                  style={{
                    padding: "6px 0",
                    borderBottom: "1px solid #f1f5f9",
                    background: draggingUid === t.track_uid ? "#eef2ff" : "transparent",
                    borderRadius: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
                      <div style={{ color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{singer}</div>
                    </div>
                    <button
                      onClick={() => onRemoveTrack(t.track_uid)}
                      style={{
                        border: "1px solid #f5c58b",
                        background: "#fff7ed",
                        color: "#b45309",
                        borderRadius: 6,
                        padding: "2px 8px",
                        fontSize: 12,
                        flexShrink: 0,
                      }}
                    >
                      移除
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
