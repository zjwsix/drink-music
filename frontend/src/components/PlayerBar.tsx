import React from "react";
import { PlayItem, playerStore } from "../store/playerStore";

type Props = {
  state: {
    status: string;
    currentItem: PlayItem | null;
    errorCode: string;
    errorMessage: string;
  };
};

function statusText(status: string) {
  if (status === "buffering") return "正在缓冲，请稍候";
  if (status === "playing") return "播放中";
  if (status === "paused") return "已暂停";
  if (status === "error") return "播放失败";
  return "未播放";
}

function fmt(sec: number) {
  const n = Math.max(0, Math.floor(sec));
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PlayerBar({ state }: Props) {
  const item = state.currentItem;
  const title = item?.song_name || "未播放";
  const sub = `${item?.singers || "-"} · ${item?.source || "-"} · ${statusText(state.status)}`;

  const current = 72;
  const duration = item?.duration && item.duration.includes(":") ? item.duration : "--:--";
  const progress = duration === "--:--" ? 22 : 34;

  const isPlaying = state.status === "playing";

  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        height: 88,
        borderTop: "1px solid #d8dde5",
        background: "rgba(255,255,255,0.95)",
        backdropFilter: "blur(8px)",
        zIndex: 98,
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          height: "100%",
          padding: "8px 16px",
          display: "grid",
          gridTemplateColumns: "1.6fr 1fr 1fr",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 10,
              border: "1px solid #cfd6e3",
              background: "linear-gradient(135deg,#1f2937 0%,#475569 45%,#94a3b8 100%)",
              boxShadow: "0 4px 12px rgba(15,23,42,.2)",
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
            <div style={{ fontSize: 12, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>
            {state.status === "error" ? <div style={{ fontSize: 12, color: "#b42318" }}>{state.errorMessage || "播放失败"}</div> : null}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center" }}>
          <button
            onClick={() => (isPlaying ? playerStore.pause() : playerStore.resume())}
            disabled={!item || state.status === "buffering"}
            aria-label={isPlaying ? "暂停" : "播放"}
            style={{
              width: 50,
              height: 50,
              borderRadius: 999,
              border: "1px solid #2b5fd7",
              background: "#2b5fd7",
              color: "#fff",
              cursor: "pointer",
              fontSize: 18,
            }}
          >
            {isPlaying ? "❚❚" : "▶"}
          </button>
          <button
            onClick={() => playerStore.stop()}
            disabled={!item}
            aria-label="停止"
            style={{
              width: 42,
              height: 42,
              borderRadius: 999,
              border: "1px solid #d0d7e6",
              background: "#fff",
              color: "#334155",
              cursor: "pointer",
            }}
          >
            ■
          </button>
          {state.status === "error" ? (
            <button
              onClick={() => playerStore.retry()}
              aria-label="继续播放"
              style={{
                width: 42,
                height: 42,
                borderRadius: 999,
                border: "1px solid #f5c58b",
                background: "#fff7ed",
                color: "#b45309",
                cursor: "pointer",
              }}
            >
              ↻
            </button>
          ) : null}
        </div>

        <div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>{`${fmt(current)} / ${duration}`}</div>
          <div style={{ width: "100%", height: 6, borderRadius: 999, background: "#e5e7eb", overflow: "hidden", marginTop: 6 }}>
            <div style={{ height: "100%", width: `${progress}%`, background: "#2b5fd7" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
