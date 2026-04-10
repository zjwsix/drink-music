import React, { useEffect, useState } from "react";
import { DownloadPanel } from "../components/DownloadPanel";
import { ResultTable } from "../components/ResultTable";
import { SearchForm } from "../components/SearchForm";
import { taskStore } from "../store/taskStore";

export function SearchPage() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const onDebugLog = () => setVersion((v) => v + 1);
    window.addEventListener("drink-music-debug-log", onDebugLog);

    taskStore.pushDebug("SearchPage mounted");
    taskStore.bindEvents().catch((err) => taskStore.pushDebug("bindEvents failed", err));
    setVersion((v) => v + 1);

    return () => window.removeEventListener("drink-music-debug-log", onDebugLog);
  }, []);

  const refresh = () => setVersion((v) => v + 1);

  const onSearch = async (keyword: string, sources: string[]) => {
    taskStore.pushDebug("page onSearch called", { keyword, sources });
    try {
      await taskStore.doSearch(keyword, sources);
      refresh();
    } catch {
      taskStore.pushDebug("page onSearch failed");
      refresh();
    }
  };

  const onDownload = async (item: any) => {
    await taskStore.doDownload(item);
    refresh();
  };

  const onCancel = async (taskId: string) => {
    await taskStore.doCancel(taskId);
    refresh();
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", padding: 16, boxSizing: "border-box" }}>
      <div style={{ flex: 1, overflow: "auto", paddingBottom: 12 }}>
        <h2 style={{ marginTop: 0 }}>drink-music</h2>
        <SearchForm onSearch={onSearch} />
        {taskStore.error ? <div style={{ color: "red", marginTop: 8 }}>{taskStore.error}</div> : null}
        <div style={{ marginTop: 10 }}>
          <ResultTable items={taskStore.searchResults} onDownload={onDownload} />
        </div>
        <div style={{ marginTop: 14 }}>
          <DownloadPanel tasks={[...taskStore.tasks.values()]} onCancel={onCancel} />
        </div>
      </div>

      <div style={{ borderTop: "1px solid #ddd", paddingTop: 10 }}>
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
  );
}
