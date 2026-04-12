import React, { useEffect, useState } from "react";
import { DownloadPanel } from "../components/DownloadPanel";
import { PlaylistPanel } from "../components/PlaylistPanel";
import { PlayerBar } from "../components/PlayerBar";
import { ResultTable } from "../components/ResultTable";
import { SearchForm } from "../components/SearchForm";
import { playlistStore } from "../store/playlistStore";
import { playerStore } from "../store/playerStore";
import { STORE_CHANGED_EVENT } from "../store/events";
import { taskStore } from "../store/taskStore";

export function SearchPage() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const onStoreChanged = () => setVersion((v) => v + 1);
    window.addEventListener(STORE_CHANGED_EVENT, onStoreChanged);

    taskStore.pushDebug("SearchPage mounted");
    playerStore.initMetrics();
    taskStore.bindEvents().catch((err) => taskStore.pushDebug("bindEvents failed", err));
    playlistStore.init().catch((err) => taskStore.pushDebug("playlist init failed", err));
    setVersion((v) => v + 1);

    return () => window.removeEventListener(STORE_CHANGED_EVENT, onStoreChanged);
  }, []);

  const onSearch = async (keyword: string, sources: string[]) => {
    taskStore.pushDebug("page onSearch called", { keyword, sources });
    try {
      await taskStore.doSearch(keyword, sources);
    } catch {
      taskStore.pushDebug("page onSearch failed");
    }
  };

  const onDownload = async (item: any) => {
    try {
      await taskStore.doDownload(item);
    } catch {
      // keep ui responsive, error already recorded in store
    }
  };

  const onCancel = async (taskId: string) => {
    await taskStore.doCancel(taskId);
  };

  const onCreatePlaylist = async () => {
    const name = window.prompt("新歌单名称", "我的新歌单");
    if (!name || !name.trim()) return;
    await playlistStore.createPlaylist(name.trim());
  };

  const onRenamePlaylist = async () => {
    const current = playlistStore.playlists.find((p) => p.id === playlistStore.selectedPlaylistId);
    if (!current) return;
    const name = window.prompt("重命名歌单", current.name);
    if (!name || !name.trim()) return;
    await playlistStore.renameSelected(name.trim());
  };

  const onDeletePlaylist = async () => {
    const current = playlistStore.playlists.find((p) => p.id === playlistStore.selectedPlaylistId);
    if (!current) return;
    if (!window.confirm(`确认删除歌单「${current.name}」吗？`)) return;
    await playlistStore.deleteSelected();
  };

  const taskList = [...taskStore.tasks.values()];
  const activeDownloadCount = taskList.filter((t) => t.status === "Pending" || t.status === "Running").length;

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", padding: 16, boxSizing: "border-box" }}>
      <div style={{ flex: 1, overflow: "auto", paddingBottom: 120 }}>
        <h2 style={{ marginTop: 0 }}>drink-music</h2>
        {taskStore.loading ? (
          <div style={{ marginBottom: 8, padding: "8px 10px", background: "#fff8db", border: "1px solid #f0d98c" }}>正在搜索，请耐心等待结果返回...</div>
        ) : null}
        {activeDownloadCount > 0 ? (
          <div style={{ marginBottom: 8, padding: "8px 10px", background: "#e9f3ff", border: "1px solid #9fc3ef" }}>
            正在处理 {activeDownloadCount} 个下载任务，请勿关闭窗口
          </div>
        ) : null}

        <SearchForm onSearch={onSearch} loading={taskStore.loading} />
        {taskStore.error ? <div style={{ color: "red", marginTop: 8 }}>{taskStore.error}</div> : null}

        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "280px 1fr", gap: 12 }}>
          <PlaylistPanel
            playlists={playlistStore.playlists}
            selectedPlaylistId={playlistStore.selectedPlaylistId}
            tracks={playlistStore.tracks}
            loading={playlistStore.loading}
            error={playlistStore.error}
            onSelect={(playlistId) => void playlistStore.selectPlaylist(playlistId)}
            onCreate={() => void onCreatePlaylist()}
            onRename={() => void onRenamePlaylist()}
            onDelete={() => void onDeletePlaylist()}
            onRemoveTrack={(trackUid) => void playlistStore.removeTrackFromSelected(trackUid)}
            onMoveTrack={(trackUid, toIndex) => void playlistStore.moveTrackInSelected(trackUid, toIndex)}
            onPlayTrack={(item) => void playerStore.play(item)}
          />

          <ResultTable
            items={taskStore.searchResults}
            onDownload={onDownload}
            onTogglePlay={(item) => playerStore.toggle(item)}
            onAddToPlaylist={(playlistId, item) => void playlistStore.addTrackToPlaylist(playlistId, item)}
            playlists={playlistStore.playlists}
            getPlayStatus={(item) => playerStore.statusForItem(item)}
            disableDownload={taskStore.loading}
          />
        </div>

        <div style={{ marginTop: 14 }}>
          <DownloadPanel tasks={taskList} onCancel={onCancel} />
        </div>

        <div style={{ borderTop: "1px solid #ddd", paddingTop: 10, marginTop: 16 }}>
          <h3 style={{ margin: "0 0 8px 0" }}>运行日志</h3>
          <div
            style={{
              background: "#101317",
              color: "#98ff98",
              padding: 10,
              height: 180,
              overflow: "auto",
              fontFamily: "Consolas, monospace",
              fontSize: 12,
              whiteSpace: "pre-wrap",
            }}
          >
            {taskStore.debugLogs.length ? taskStore.debugLogs.join("\n") : "暂无日志"}
          </div>
        </div>
      </div>

      {playlistStore.toast ? (
        <div
          style={{
            position: "fixed",
            right: 16,
            bottom: 130,
            zIndex: 150,
            background: "#0f172a",
            color: "#fff",
            borderRadius: 8,
            padding: "9px 12px",
            fontSize: 13,
            boxShadow: "0 8px 20px rgba(15,23,42,.3)",
          }}
        >
          {playlistStore.toast}
        </div>
      ) : null}

      <PlayerBar
        state={{
          status: playerStore.status,
          currentItem: playerStore.currentItem,
          currentCoverUrl: playerStore.currentCoverUrl,
          currentTimeSec: playerStore.currentTimeSec,
          durationSec: playerStore.durationSec,
          errorCode: playerStore.errorCode,
          errorMessage: playerStore.errorMessage,
          probeMessage: playerStore.probeMessage,
          lyricStatus: playerStore.lyricStatus,
          lyricLines: playerStore.lyricLines,
        }}
      />
    </div>
  );
}
