import React, { useEffect, useState } from "react";
import { DownloadPanel } from "../components/DownloadPanel";
import { PlayerBar } from "../components/PlayerBar";
import { ResultTable } from "../components/ResultTable";
import { SearchForm } from "../components/SearchForm";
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

        <div style={{ marginTop: 10 }}>
          <ResultTable
            items={taskStore.searchResults}
            onDownload={onDownload}
            onTogglePlay={(item) => playerStore.toggle(item)}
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
        }}
      />
    </div>
  );
}
