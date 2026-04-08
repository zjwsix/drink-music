use std::collections::HashMap;
use std::sync::Mutex;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub enum TaskStatus {
    Pending,
    Running,
    Success,
    Failed,
    Canceled,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskState {
    pub task_id: String,
    pub status: TaskStatus,
    pub percent: Option<i32>,
    pub message: Option<String>,
}

#[derive(Default)]
pub struct TaskManager {
    pub inner: Mutex<HashMap<String, TaskState>>,
}

impl TaskManager {
    pub fn create_task(&self, task_id: &str) {
        let mut lock = self.inner.lock().expect("task manager poisoned");
        lock.insert(
            task_id.to_string(),
            TaskState {
                task_id: task_id.to_string(),
                status: TaskStatus::Pending,
                percent: Some(0),
                message: None,
            },
        );
    }

    pub fn update_progress(&self, task_id: &str, percent: Option<i32>) {
        let mut lock = self.inner.lock().expect("task manager poisoned");
        if let Some(item) = lock.get_mut(task_id) {
            item.status = TaskStatus::Running;
            item.percent = percent;
        }
    }

    pub fn finish_task(&self, task_id: &str, msg: Option<String>) {
        let mut lock = self.inner.lock().expect("task manager poisoned");
        if let Some(item) = lock.get_mut(task_id) {
            item.status = TaskStatus::Success;
            item.percent = Some(100);
            item.message = msg;
        }
    }

    pub fn fail_task(&self, task_id: &str, msg: Option<String>) {
        let mut lock = self.inner.lock().expect("task manager poisoned");
        if let Some(item) = lock.get_mut(task_id) {
            item.status = TaskStatus::Failed;
            item.message = msg;
        }
    }

    pub fn cancel_task(&self, task_id: &str) {
        let mut lock = self.inner.lock().expect("task manager poisoned");
        if let Some(item) = lock.get_mut(task_id) {
            item.status = TaskStatus::Canceled;
        }
    }
}
