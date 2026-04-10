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
    probeMessage: string;
  };
};

function statusText(status: string) {
  if (status === "buffering") return "\u6b63\u5728\u7f13\u51b2\uff0c\u8bf7\u7a0d\u5019";
  if (status === "playing") return "\u64ad\u653e\u4e2d";
  if (status === "paused") return "\u5df2\u6682\u505c";
  if (status === "error") return "\u64ad\u653e\u5931\u8d25";
  return "\u672a\u64ad\u653e";
}

function fmt(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const n = Math.floor(sec);
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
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
  const title = item?.song_name || "\u672a\u64ad\u653e";
  const sub = `${item?.singers || "-"} \u00b7 ${item?.source || "-"} \u00b7 ${statusText(state.status)}`;

  const current = state.currentTimeSec || 0;
  const duration = Number.isFinite(state.durationSec) && state.durationSec > 0 ? state.durationSec : NaN;
  const progress = Number.isFinite(duration) && duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;

  const isPlaying = state.status === "playing";
  const actionLabel = isPlaying ? "\u6682\u505c" : state.errorCode === "PLAY_START_REJECTED" ? "\u7ee7\u7eed\u64ad\u653e" : "\u64ad\u653e";
  const canControl = !!item && state.status !== "buffering";
  const tip = playerStore.consecutiveSourceErrorTip();
  const healthTip = playerStore.sourceHealthTip();
  const source = item?.source || "";
  const sourceSummary = source ? playMetricsStore.sourceSummary(source) : null;
  const onPrimaryAction = () => {
    if (isPlaying) {
      playerStore.pause();
      return;
    }
    if (state.status === "error") {
      playerStore.retry();
      return;
    }
    void playerStore.resume();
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
            {state.status === "error" ? <div style={{ fontSize: 12, color: "#b42318" }}>{state.errorMessage || "\u64ad\u653e\u5931\u8d25"}</div> : null}
            {state.status === "error" && state.probeMessage ? <div style={{ fontSize: 12, color: "#92400e" }}>{state.probeMessage}</div> : null}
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
            aria-label="\u505c\u6b62"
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
              aria-label="\u91cd\u8bd5"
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
          {!playMetricsStore.storageWarning && healthTip ? (
            <div style={{ marginTop: 5, fontSize: 11, color: "#92400e" }}>{healthTip}</div>
          ) : null}
          {!playMetricsStore.storageWarning && sourceSummary && sourceSummary.attempts > 0 ? (
            <div style={{ marginTop: 5, fontSize: 11, color: "#6b7280" }}>
              {`\u8fd17\u5929\u5c1d\u8bd5 ${sourceSummary.attempts} \u6b21 \u00b7 \u5931\u8d25\u7387 ${(sourceSummary.failureRate * 100).toFixed(0)}% \u00b7 \u8d85\u65f6\u7387 ${(sourceSummary.timeoutRate * 100).toFixed(0)}%`}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
