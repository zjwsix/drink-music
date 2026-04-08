import React, { useEffect, useState } from "react";
import { DownloadPanel } from "../components/DownloadPanel";
import { ResultTable } from "../components/ResultTable";
import { SearchForm } from "../components/SearchForm";
import { taskStore } from "../store/taskStore";

export function SearchPage() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    taskStore.bindEvents().catch(console.error);
  }, []);

  const refresh = () => setVersion((v) => v + 1);

  const onSearch = async (keyword: string, sources: string[]) => {
    try {
      await taskStore.doSearch(keyword, sources);
      refresh();
    } catch {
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
      <SearchForm onSearch={onSearch} />
      {taskStore.error ? <div style={{ color: "red" }}>{taskStore.error}</div> : null}
      <ResultTable items={taskStore.searchResults} onDownload={onDownload} />
      <DownloadPanel tasks={[...taskStore.tasks.values()]} onCancel={onCancel} />
    </div>
  );
}
