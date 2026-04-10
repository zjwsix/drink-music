import React from "react";
import { PlayItem, playerStore } from "../store/playerStore";
import { playMetricsStore } from "../store/playMetricsStore";

type Props = {
  state: {
    status: string;
    currentItem: PlayItem | null;
    currentCoverUrl: string;
    currentTimeSec: number;
    durationSec: number;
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
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const n = Math.floor(sec);
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function PlayIcon() {
  return <span style={{ marginLeft: 2, fontSize: 18, lineHeight: 1 }}>▶</span>;
}

function PauseIcon() {
  return <span style={{ fontSize: 16, lineHeight: 1 }}>❚❚</span>;
}

function StopIcon() {
  return <span style={{ fontSize: 14, lineHeight: 1 }}>■</span>;
}

export function PlayerBar({ state }: Props) {
  const item = state.currentItem;
  const title = item?.song_name || "未播放";
  const sub = `${item?.singers || "-"} · ${item?.source || "-"} · ${statusText(state.status)}`;

  const current = state.currentTimeSec || 0;
  const duration = Number.isFinite(state.durationSec) && state.durationSec > 0 ? state.durationSec : NaN;
  const progress = Number.isFinite(duration) && duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;

  const isPlaying = state.status === "playing";
  const actionLabel = isPlaying ? "暂停" : state.errorCode === "PLAY_START_REJECTED" ? "继续播放" : "播放";
  const canControl = !!item && state.status !== "buffering";
  const tip = playerStore.consecutiveSourceErrorTip();
  const source = item?.source || "";
  const failureRate = source ? playMetricsStore.sourceFailureRate(source) : 0;
  const onPrimaryAction = () => {
    if (isPlaying) {
      playerStore.pause();
      return;
    }
    if (state.status === "error") {
      playerStore.retry();
      return;
    }
    playerStore.resume();
  };

  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        height: 96,
        borderTop: "1px solid #d8dde5",
        background: "rgba(255,255,255,0.97)",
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
          gridTemplateColumns: "1.8fr 1fr 1fr",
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
              overflow: "hidden",
              background: "linear-gradient(135deg,#1f2937 0%,#475569 45%,#94a3b8 100%)",
              boxShadow: "0 4px 12px rgba(15,23,42,.2)",
              flexShrink: 0,
            }}
          >
            {state.currentCoverUrl ? (
              <img src={state.currentCoverUrl} alt="cover" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : null}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
            <div style={{ fontSize: 12, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>
            {state.status === "error" ? <div style={{ fontSize: 12, color: "#b42318" }}>{state.errorMessage || "播放失败"}</div> : null}
            {tip ? <div style={{ fontSize: 12, color: "#92400e" }}>{tip}</div> : null}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center" }}>
          <button
            onClick={onPrimaryAction}
            disabled={!canControl}
            aria-label={actionLabel}
            style={{
              width: 50,
              height: 50,
              borderRadius: 999,
              border: "1px solid #2b5fd7",
              background: "#2b5fd7",
              color: "#fff",
              cursor: canControl ? "pointer" : "not-allowed",
            }}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button
            onClick={() => playerStore.stop()}
            disabled={!item}
            aria-label="停止"
            style={{
              width: 40,
              height: 40,
              borderRadius: 999,
              border: "1px solid #d0d7e6",
              background: "#fff",
              color: "#334155",
              cursor: item ? "pointer" : "not-allowed",
            }}
          >
            <StopIcon />
          </button>
          {state.status === "error" ? (
            <button
              onClick={() => playerStore.retry()}
              aria-label="重试"
              style={{
                width: 40,
                height: 40,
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
          <div style={{ fontSize: 12, color: "#4b5563", display: "flex", justifyContent: "space-between" }}>
            <span>{fmt(current)}</span>
            <span>{Number.isFinite(duration) ? fmt(duration) : "--:--"}</span>
          </div>
          <div style={{ width: "100%", height: 6, borderRadius: 999, background: "#e5e7eb", overflow: "hidden", marginTop: 6 }}>
            <div style={{ height: "100%", width: `${progress}%`, background: "#2b5fd7", transition: "width .2s linear" }} />
          </div>
          {playMetricsStore.storageWarning ? (
            <div style={{ marginTop: 5, fontSize: 11, color: "#92400e" }}>{playMetricsStore.storageWarning}</div>
          ) : null}
          {!playMetricsStore.storageWarning && failureRate >= 0.2 ? (
            <div style={{ marginTop: 5, fontSize: 11, color: "#92400e" }}>该音源近期失败率偏高，建议切换音源</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
