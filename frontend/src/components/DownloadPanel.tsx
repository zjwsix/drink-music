import React from "react";
import { Task } from "../store/taskStore";

type Props = {
  tasks: Task[];
  onCancel: (taskId: string) => void;
};

export function DownloadPanel({ tasks, onCancel }: Props) {
  const statusText = (status: Task["status"]) => {
    if (status === "Pending") return "准备中";
    if (status === "Running") return "下载中";
    if (status === "Success") return "已完成";
    if (status === "Failed") return "失败";
    return "已取消";
  };

  return (
    <div>
      <h3>下载任务</h3>
      {tasks.length === 0 ? <div style={{ color: "#666" }}>暂无下载任务</div> : null}
      {tasks.map((t) => (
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
