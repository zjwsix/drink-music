import React, { useEffect, useMemo, useRef, useState } from "react";
import { LyricLine } from "../services/lyricService";
import { LyricStatus, PlayItem, playerStore } from "../store/playerStore";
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
    lyricStatus: LyricStatus;
    lyricLines: LyricLine[];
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

function findActiveLyricIndex(lines: LyricLine[], currentSec: number): number {
  if (!lines.length) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= currentSec + 0.2) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

export function PlayerBar({ state }: Props) {
  const [detailOpen, setDetailOpen] = useState(false);
  const lyricRefs = useRef<Array<HTMLDivElement | null>>([]);
  const item = state.currentItem;
  const title = item?.song_name || "未播放";
  const sub = `${item?.singers || "-"} · ${item?.source || "-"} · ${statusText(state.status)}`;
  const album = String(item?.raw?.album || item?.raw?.album_name || item?.raw?.albumName || "");

  const current = state.currentTimeSec || 0;
  const duration = Number.isFinite(state.durationSec) && state.durationSec > 0 ? state.durationSec : NaN;
  const progress = Number.isFinite(duration) && duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;
  const activeLyricIndex = useMemo(() => findActiveLyricIndex(state.lyricLines, current), [state.lyricLines, current]);

  const isPlaying = state.status === "playing";
  const actionLabel = isPlaying ? "暂停" : state.errorCode === "PLAY_START_REJECTED" ? "继续播放" : "播放";
  const canControl = !!item && state.status !== "buffering";
  const tip = playerStore.consecutiveSourceErrorTip();
  const healthTip = playerStore.sourceHealthTip();
  const source = item?.source || "";
  const sourceSummary = source ? playMetricsStore.sourceSummary(source) : null;

  useEffect(() => {
    if (!detailOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [detailOpen]);

  useEffect(() => {
    if (!detailOpen) return;
    if (activeLyricIndex < 0) return;
    const el = lyricRefs.current[activeLyricIndex];
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [detailOpen, activeLyricIndex]);

  useEffect(() => {
    setDetailOpen(false);
  }, [item?.item_id, item?.download_url]);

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
    <>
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
            <button
              disabled={!item}
              onClick={() => setDetailOpen(true)}
              aria-label="打开歌曲详情"
              style={{
                width: 56,
                height: 56,
                borderRadius: 10,
                border: "1px solid #cfd6e3",
                overflow: "hidden",
                background: "linear-gradient(135deg,#1f2937 0%,#475569 45%,#94a3b8 100%)",
                boxShadow: "0 4px 12px rgba(15,23,42,.2)",
                flexShrink: 0,
                padding: 0,
                cursor: item ? "pointer" : "not-allowed",
              }}
            >
              {state.currentCoverUrl ? (
                <img src={state.currentCoverUrl} alt="cover" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : null}
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
              <div style={{ fontSize: 12, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>
              {state.status === "error" ? <div style={{ fontSize: 12, color: "#b42318" }}>{state.errorMessage || "播放失败"}</div> : null}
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
            {!playMetricsStore.storageWarning && healthTip ? (
              <div style={{ marginTop: 5, fontSize: 11, color: "#92400e" }}>{healthTip}</div>
            ) : null}
            {!playMetricsStore.storageWarning && sourceSummary && sourceSummary.attempts > 0 ? (
              <div style={{ marginTop: 5, fontSize: 11, color: "#6b7280" }}>
                {`近7天尝试 ${sourceSummary.attempts} 次 · 失败率 ${(sourceSummary.failureRate * 100).toFixed(0)}% · 超时率 ${(sourceSummary.timeoutRate * 100).toFixed(0)}%`}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {detailOpen && item ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 140 }}>
          <div
            onClick={() => setDetailOpen(false)}
            style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,.45)", backdropFilter: "blur(3px)" }}
          />
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "6%",
              transform: "translateX(-50%)",
              width: "min(920px, 94vw)",
              height: "min(760px, 88vh)",
              borderRadius: 16,
              background: "linear-gradient(180deg,#f8fafc 0%,#eef2ff 100%)",
              border: "1px solid #dbe3f2",
              boxShadow: "0 20px 50px rgba(2,6,23,.35)",
              display: "grid",
              gridTemplateRows: "auto 1fr auto",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px", borderBottom: "1px solid #dbe3f2" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div style={{ width: 44, height: 44, borderRadius: 8, overflow: "hidden", border: "1px solid #cfd6e3", background: "#fff", flexShrink: 0 }}>
                  {state.currentCoverUrl ? (
                    <img src={state.currentCoverUrl} alt="cover" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : null}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
                  <div style={{ fontSize: 12, color: "#64748b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {(item?.singers || "-") + " · " + (item?.source || "-")}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailOpen(false)}
                style={{ border: "1px solid #cbd5e1", background: "#fff", borderRadius: 10, padding: "6px 10px", cursor: "pointer", color: "#334155" }}
              >
                关闭
              </button>
            </div>

            <div style={{ overflow: "auto", padding: 16 }}>
              {state.lyricStatus === "loading" ? <div style={{ color: "#64748b", fontSize: 13 }}>正在加载歌词...</div> : null}

              {state.lyricStatus === "ready" && state.lyricLines.length > 0 ? (
                <div
                  style={{
                    background: "rgba(255,255,255,.78)",
                    border: "1px solid #dbe3f2",
                    borderRadius: 12,
                    padding: "14px 18px",
                    maxHeight: "58vh",
                    overflow: "auto",
                  }}
                >
                  {state.lyricLines.map((line, idx) => {
                    const dist = activeLyricIndex < 0 ? 99 : Math.abs(idx - activeLyricIndex);
                    const active = idx === activeLyricIndex;
                    let opacity = 0.45;
                    if (active) opacity = 1;
                    else if (dist <= 1) opacity = 0.84;
                    else if (dist <= 2) opacity = 0.68;
                    return (
                      <div
                        key={`${line.timeSec}-${idx}`}
                        ref={(el: HTMLDivElement | null) => {
                          lyricRefs.current[idx] = el;
                        }}
                        style={{
                          padding: "6px 0",
                          fontSize: active ? 22 : 18,
                          fontWeight: active ? 700 : 500,
                          color: active ? "#1d4ed8" : "#334155",
                          opacity,
                          transform: active ? "translateY(0) scale(1.02)" : "translateY(0) scale(1)",
                          transition: "opacity .35s ease, color .35s ease, transform .35s ease, font-size .35s ease",
                          textAlign: "center",
                          lineHeight: 1.5,
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {line.text}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {state.lyricStatus !== "loading" && !(state.lyricStatus === "ready" && state.lyricLines.length > 0) ? null : (
                <div style={{ marginTop: 14 }} />
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
                <div style={{ background: "#fff", border: "1px solid #dbe3f2", borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 12, color: "#64748b" }}>歌曲名</div>
                  <div style={{ marginTop: 3, color: "#0f172a", wordBreak: "break-word" }}>{title}</div>
                </div>
                <div style={{ background: "#fff", border: "1px solid #dbe3f2", borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 12, color: "#64748b" }}>歌手</div>
                  <div style={{ marginTop: 3, color: "#0f172a", wordBreak: "break-word" }}>{item?.singers || "-"}</div>
                </div>
                <div style={{ background: "#fff", border: "1px solid #dbe3f2", borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 12, color: "#64748b" }}>专辑</div>
                  <div style={{ marginTop: 3, color: "#0f172a", wordBreak: "break-word" }}>{album || "-"}</div>
                </div>
                <div style={{ background: "#fff", border: "1px solid #dbe3f2", borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 12, color: "#64748b" }}>时长</div>
                  <div style={{ marginTop: 3, color: "#0f172a" }}>{Number.isFinite(duration) ? fmt(duration) : item?.duration || "-"}</div>
                </div>
              </div>
            </div>

            <div style={{ borderTop: "1px solid #dbe3f2", padding: "10px 16px", fontSize: 12, color: "#64748b" }}>
              {state.lyricStatus === "ready" ? "歌词随播放进度自动同步" : "未检测到可用歌词，已仅展示歌曲详情"}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
