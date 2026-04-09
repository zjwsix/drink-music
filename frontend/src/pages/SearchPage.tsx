import React, { useEffect, useState } from "react";
import { RuntimeInfo, runtimeInfo } from "../api/tauriApi";
import { DownloadPanel } from "../components/DownloadPanel";
import { ResultTable } from "../components/ResultTable";
import { SearchForm } from "../components/SearchForm";
import { taskStore } from "../store/taskStore";

const DEBUG_BUILD = "debug-build-2026-04-09-22:00";

export function SearchPage() {
  const [, setVersion] = useState(0);
  const [rt, setRt] = useState<RuntimeInfo | null>(null);

  useEffect(() => {
    const onDebugLog = () => setVersion((v) => v + 1);
    window.addEventListener("drink-music-debug-log", onDebugLog);

    taskStore.pushDebug("SearchPage mounted", { build: DEBUG_BUILD });
    taskStore.bindEvents().catch((err) => taskStore.pushDebug("bindEvents failed", err));
    runtimeInfo()
      .then((info) => {
        setRt(info);
        taskStore.pushDebug("runtime_info loaded", info);
      })
      .catch((err) => taskStore.pushDebug("runtime_info failed", err));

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
    <div style={{ padding: 20 }}>
      <h2>drink-music</h2>
      <div style={{ color: "#fff", background: "#c0392b", padding: "8px 10px", fontWeight: 700 }}>
        DEBUG BUILD MARKER: {DEBUG_BUILD}
      </div>
      <div style={{ marginTop: 8, marginBottom: 12, fontSize: 12 }}>
        runtime_info: {rt ? JSON.stringify(rt) : "loading..."}
      </div>

      <SearchForm onSearch={onSearch} />
      {taskStore.error ? <div style={{ color: "red" }}>{taskStore.error}</div> : null}
      <ResultTable items={taskStore.searchResults} onDownload={onDownload} />
      <DownloadPanel tasks={[...taskStore.tasks.values()]} onCancel={onCancel} />

      <div style={{ marginTop: 16 }}>
        <h3>Debug Logs</h3>
        <div
          style={{
            background: "#111",
            color: "#0f0",
            padding: 10,
            height: 180,
            overflow: "auto",
            fontFamily: "Consolas, monospace",
            fontSize: 12,
            whiteSpace: "pre-wrap",
          }}
        >
          {taskStore.debugLogs.length ? taskStore.debugLogs.join("\n") : "No logs yet"}
        </div>
      </div>
    </div>
  );
}
