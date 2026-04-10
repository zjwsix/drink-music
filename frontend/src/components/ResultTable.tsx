import React from "react";
import { PlayerStatus } from "../store/playerStore";

type Props = {
  items: any[];
  onDownload: (item: any) => void;
  onTogglePlay: (item: any) => void;
  getPlayStatus: (item: any) => PlayerStatus;
  disableDownload?: boolean;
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

export function ResultTable({ items, onDownload, onTogglePlay, getPlayStatus, disableDownload = false }: Props) {
  const columns = [
    { key: "source", title: "source" },
    { key: "song_name", title: "song_name" },
    { key: "singers", title: "singers" },
    { key: "album", title: "album" },
    { key: "duration", title: "duration" },
    { key: "file_size", title: "file_size" },
    { key: "ext", title: "ext" },
  ];

  return (
    <div style={{ overflowX: "auto" }}>
      <table width="100%" border={1} cellPadding={6} style={{ minWidth: 1400, tableLayout: "fixed", borderColor: "#d8dde5" }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key}>{col.title}</th>
            ))}
            <th>试听</th>
            <th>下载</th>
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
              >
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
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
