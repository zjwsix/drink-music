import React from "react";
import { Task } from "../store/taskStore";

type Props = {
  tasks: Task[];
  onCancel: (taskId: string) => void;
};

export function DownloadPanel({ tasks, onCancel }: Props) {
  return (
    <div>
      <h3>下载任务</h3>
      {tasks.map((t) => (
        <div key={t.task_id} style={{ marginBottom: 8 }}>
          <span>{t.task_id}</span>
          <span style={{ marginLeft: 8 }}>{t.status}</span>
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
