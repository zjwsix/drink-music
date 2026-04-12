import React, { useEffect, useMemo, useState } from "react";
import { Playlist } from "../api/tauriApi";
import { PlayerStatus } from "../store/playerStore";

type Props = {
  items: any[];
  onDownload: (item: any) => void;
  onTogglePlay: (item: any) => void;
  onAddToPlaylist: (playlistId: string, item: any) => void;
  playlists: Playlist[];
  getPlayStatus: (item: any) => PlayerStatus;
  disableDownload?: boolean;
};

type ContextState = {
  open: boolean;
  x: number;
  y: number;
  item: any | null;
  openSubmenu: boolean;
};

function statusLabel(status: PlayerStatus) {
  if (status === "playing") return "播放中";
  if (status === "buffering") return "缓冲中";
  if (status === "paused") return "已暂停";
  if (status === "error") return "失败";
  return "待播放";
}

function statusStyle(status: PlayerStatus): React.CSSProperties {
  if (status === "playing") return { color: "#1f7a4f", border: "1px solid #7cc7a3", background: "#ecfdf3" };
  if (status === "buffering") return { color: "#9a6b00", border: "1px solid #f4c27a", background: "#fff7ed" };
  if (status === "error") return { color: "#b42318", border: "1px solid #f5a5a0", background: "#fef3f2" };
  return { color: "#6b7280", border: "1px solid #d1d5db", background: "#f9fafb" };
}

export function ResultTable({
  items,
  onDownload,
  onTogglePlay,
  onAddToPlaylist,
  playlists,
  getPlayStatus,
  disableDownload = false,
}: Props) {
  const [ctx, setCtx] = useState<ContextState>({
    open: false,
    x: 0,
    y: 0,
    item: null,
    openSubmenu: false,
  });

  useEffect(() => {
    const close = () => setCtx((s) => ({ ...s, open: false, item: null, openSubmenu: false }));
    window.addEventListener("click", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, []);

  const columns = useMemo(
    () => [
      { key: "source", title: "source" },
      { key: "song_name", title: "song_name" },
      { key: "singers", title: "singers" },
      { key: "album", title: "album" },
      { key: "duration", title: "duration" },
      { key: "file_size", title: "file_size" },
      { key: "ext", title: "ext" },
    ],
    []
  );

  return (
    <div style={{ position: "relative" }}>
      <div style={{ overflowX: "auto" }}>
        <table width="100%" border={1} cellPadding={6} style={{ minWidth: 1400, tableLayout: "fixed", borderColor: "#d8dde5" }}>
          <thead>
            <tr>
              <th>试听</th>
              <th>下载</th>
              {columns.map((col) => (
                <th key={col.key}>{col.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const status = getPlayStatus(item);
              const isActive = status !== "idle";
              return (
                <tr
                  key={item.item_id ?? `${item.source}-${item.song_name}-${item.download_url}`}
                  style={isActive ? { background: "#e9f3ff" } : undefined}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtx({
                      open: true,
                      x: e.clientX,
                      y: e.clientY,
                      item,
                      openSubmenu: true,
                    });
                  }}
                >
                  <td>
                    <button onClick={() => onTogglePlay(item)}>
                      {status === "playing" || status === "buffering" ? "暂停" : status === "error" ? "重试" : "播放"}
                    </button>
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: 12,
                        borderRadius: 999,
                        padding: "2px 8px",
                        ...statusStyle(status),
                      }}
                    >
                      {statusLabel(status)}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => onDownload(item)} disabled={disableDownload}>
                      {disableDownload ? "请稍候..." : "下载"}
                    </button>
                  </td>
                  {columns.map((col) => {
                    const value = item?.[col.key];
                    const text = value === null || value === undefined || value === "" ? "-" : String(value);
                    return (
                      <td
                        key={col.key}
                        title={text}
                        style={{
                          maxWidth: col.key === "download_url" || col.key === "work_dir" ? 320 : 180,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {ctx.open ? (
        <div
          style={{
            position: "fixed",
            left: ctx.x,
            top: ctx.y,
            minWidth: 188,
            background: "#fff",
            border: "1px solid #d8dde5",
            borderRadius: 10,
            boxShadow: "0 12px 28px rgba(15,23,42,.22)",
            padding: 6,
            zIndex: 160,
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseLeave={() => setCtx((s) => ({ ...s, openSubmenu: false }))}
        >
          <button
            type="button"
            onMouseEnter={() => setCtx((s) => ({ ...s, openSubmenu: true }))}
            onClick={() => setCtx((s) => ({ ...s, openSubmenu: !s.openSubmenu }))}
            style={{
              width: "100%",
              border: 0,
              background: "transparent",
              color: "#111827",
              borderRadius: 8,
              padding: "8px 10px",
              fontSize: 13,
              textAlign: "left",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>添加到歌单</span>
            <span>▶</span>
          </button>
          {ctx.openSubmenu ? (
            <div
              style={{
                position: "absolute",
                left: "calc(100% - 4px)",
                top: 6,
                minWidth: 176,
                background: "#fff",
                border: "1px solid #d8dde5",
                borderRadius: 10,
                boxShadow: "0 12px 28px rgba(15,23,42,.2)",
                padding: 6,
              }}
            >
              {!playlists.length ? (
                <div style={{ fontSize: 12, color: "#6b7280", padding: "8px 10px" }}>暂无歌单</div>
              ) : (
                playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      if (!ctx.item) return;
                      onAddToPlaylist(pl.id, ctx.item);
                      setCtx((s) => ({ ...s, open: false, item: null, openSubmenu: false }));
                    }}
                    style={{
                      width: "100%",
                      border: 0,
                      background: "transparent",
                      color: "#111827",
                      borderRadius: 8,
                      padding: "8px 10px",
                      fontSize: 13,
                      textAlign: "left",
                    }}
                  >
                    {pl.name}
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
