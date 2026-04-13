import React, { useMemo, useState } from "react";
import { Task } from "../store/taskStore";

type Props = {
  tasks: Task[];
  onCancel: (taskId: string) => void;
};

export function DownloadPanel({ tasks, onCancel }: Props) {
  const [activeTab, setActiveTab] = useState<"running" | "completed">("running");

  const statusText = (status: Task["status"]) => {
    if (status === "Pending") return "准备中";
    if (status === "Running") return "下载中";
    if (status === "Success") return "已完成";
    if (status === "Failed") return "失败";
    return "已取消";
  };

  const runningTasks = useMemo(
    () => tasks.filter((t) => t.status === "Pending" || t.status === "Running"),
    [tasks]
  );
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.status === "Success" || t.status === "Failed" || t.status === "Canceled"),
    [tasks]
  );
  const shownTasks = activeTab === "running" ? runningTasks : completedTasks;

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    border: active ? "1px solid #2b5fd7" : "1px solid #d8dde5",
    background: active ? "#2b5fd7" : "#fff",
    color: active ? "#fff" : "#334155",
    borderRadius: 8,
    padding: "6px 10px",
    fontSize: 13,
    cursor: "pointer",
  });

  return (
    <div>
      <h3>下载任务</h3>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <button style={tabBtnStyle(activeTab === "running")} onClick={() => setActiveTab("running")}>
          下载中 ({runningTasks.length})
        </button>
        <button style={tabBtnStyle(activeTab === "completed")} onClick={() => setActiveTab("completed")}>
          已完成 ({completedTasks.length})
        </button>
      </div>

      {shownTasks.length === 0 ? (
        <div style={{ color: "#666" }}>{activeTab === "running" ? "暂无下载中任务" : "暂无已完成任务"}</div>
      ) : null}

      {shownTasks.map((t) => (
        <div key={t.task_id} style={{ marginBottom: 8 }}>
          <span>{t.task_id}</span>
          <span style={{ marginLeft: 8 }}>{statusText(t.status)}</span>
          <span style={{ marginLeft: 8 }}>{t.percent ?? "-"}%</span>
          {t.status === "Running" ? (
            <button style={{ marginLeft: 8 }} onClick={() => onCancel(t.task_id)}>
              取消
            </button>
          ) : null}
          {t.message ? <div>{t.message}</div> : null}
        </div>
      ))}
    </div>
  );
}
