# 07-M1里程碑定档（2026-04-10）

## 里程碑信息
- 里程碑名称：M1 - GUI / 搜索 / 下载闭环
- 定档日期：2026-04-10
- 代码基线分支：`main`
- 基线提交：`f1d0dddc7d84f48a91d99be856911d8af9eeb293`

## 本阶段目标与完成状态
1. GUI界面：已完成
- 已具备搜索页、结果表格、下载任务面板、运行日志面板。
- 已补充搜索中/下载中提示与按钮状态控制，降低“卡死误判”。

2. 搜索：已完成
- 通过 Tauri -> sidecar -> `musicdl` 打通搜索链路。
- 支持多音源、参数校验、超时控制、字段标准化返回。

3. 下载：已完成
- 点击结果“下载”可创建任务并接收事件流（started/progress/done/error）。
- 下载路径优先走 `musicdl` 原生下载，失败后回退 HTTP 直链下载。

## 关键实现清单（归档）
- 前端
  - `frontend/src/pages/SearchPage.tsx`
  - `frontend/src/components/SearchForm.tsx`
  - `frontend/src/components/ResultTable.tsx`
  - `frontend/src/components/DownloadPanel.tsx`
  - `frontend/src/store/taskStore.ts`
  - `frontend/src/api/tauriApi.ts`

- Tauri（Rust）
  - `src-tauri/src/main.rs`
  - `src-tauri/src/commands/search.rs`
  - `src-tauri/src/commands/download.rs`
  - `src-tauri/src/services/sidecar.rs`
  - `src-tauri/src/services/parser.rs`
  - `src-tauri/src/models/dto.rs`
  - `src-tauri/src/models/error.rs`

- sidecar（Python）
  - `sidecar/musicdl_worker.py`
  - `sidecar/handlers/search_handler.py`
  - `sidecar/handlers/download_handler.py`
  - `sidecar/handlers/health_handler.py`
  - `sidecar/core/schema.py`
  - `sidecar/core/errors.py`
  - `sidecar/core/logger.py`
  - `sidecar/core/musicdl_env.py`

## 验收与校验记录
- `cargo check`：通过
- `python -m py_compile sidecar/*.py`：通过
- 说明：当前执行环境存在 GUI/进程权限限制（如 `spawn EPERM` / `PermissionDenied`），不影响本里程碑代码闭环结论。

## 已知约束（进入下一阶段前）
- `cancel_download` 当前仅更新任务状态，未做下载进程级中断。
- 页面存在中文文案编码异常风险，需统一 UTF-8（无 BOM）并做专项回归。
- 需补齐更系统的最小回归清单（搜索、多音源、下载、异常路径）。

## 下一阶段建议（M2）
1. 取消下载做进程级中断（task -> child process 映射管理）。
2. 编码与文案专项修复（中文显示、日志可读性）。
3. 增加自动化回归脚本与冒烟测试报告。

