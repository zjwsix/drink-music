# M2 TECH DESIGN v2（结合 M1 代码基线）

## 0. 适用基线
- 项目：`drink-music`
- 当前分层：`React(Vite) + Tauri(Rust) + Python sidecar(musicdl)`
- 关键版本：
  - Frontend: React 18 + `@tauri-apps/api` 1.5.3
  - Tauri: 1.6（`api-all`）
  - Sidecar: `musicdl` + requests

本文针对当前代码结构，不是抽象方案。

## 1. M1 现状与约束（从代码出发）

### 1.1 已有能力（可直接复用）
1. 搜索链路已稳定
- 前端调用：`frontend/src/api/tauriApi.ts` -> `invoke("search_music")`
- Rust 命令：`src-tauri/src/commands/search.rs`
- Sidecar 搜索：`sidecar/handlers/search_handler.py`
- 返回字段中已有 `download_url`、`source`、`duration`、`ext`、`raw`

2. 下载链路已稳定
- 前端发起：`start_download`
- Rust 事件转发：`download_event`
- Store 状态管理：`frontend/src/store/taskStore.ts`

3. 页面刷新机制
- 当前由 `SearchPage.tsx` 使用 `setVersion` + 自定义 `drink-music-debug-log` 事件驱动刷新。

### 1.2 M1 技术约束（M2 必须考虑）
1. 搜索结果模型当前是 `any[]`
- `taskStore.searchResults`/`ResultTable` 仍是弱类型。
- M2 引入播放后，弱类型会放大运行时错误概率。

2. 当前中文文案存在编码历史问题
- `SearchPage.tsx` 中已有乱码文案痕迹。
- M2 新增 UI 文案需统一 UTF-8（无 BOM）并走一次编码回归。

3. Tauri 环境权限在某些机器有限制
- M1 记录中已有 `PermissionDenied`/`spawn EPERM`。
- M2 方案应优先减少新增 native 进程/端口依赖。

## 2. M2 目标（结合当前栈）

### 2.1 业务目标
- 在"搜索结果"内增加试听，不实现本地文件播放。
- 支持边缓冲边播（streaming play）。
- 播放与下载并行，互不阻塞。

### 2.2 技术目标
- M2.1 不新增 Rust/sidecar 播放接口，先在前端基于 `download_url` 直连 HTMLAudioElement。
- M2.2 若直连失败率高，再增加 Rust/sidecar 代理流（作为增强项，不先做）。

## 3. 方案选择与取舍（基于现有实现）

### 3.1 方案 A：前端直连播放（M2.1 采用）
- 实现位置：`frontend` 层。
- 原因：
  - M1 搜索结果已包含可用 `download_url`。
  - 不引入新 IPC 协议，改动面最小。
  - 不增加 sidecar 长连接复杂度。

风险：
- 某些音源 URL 可能需要特定 header/cookie，浏览器直连失败。

### 3.2 方案 B：Tauri/sidecar 代理流（M2.3 预留）
- 触发条件：A 方案失败率 > 阈值（见第 10 节）。
- 代价：新增后端接口、流转发、资源管理、更多测试面。

结论：先 A 后 B，符合当前 M1 架构演进路径。

## 4. 目标代码改动点（逐文件）

## 4.1 前端新增
1. `frontend/src/store/playerStore.ts`（新增）
- 职责：全局播放状态机。
- 状态：`idle | buffering | playing | paused | error`
- 数据：`currentItem`、`errorCode`、`errorMessage`、`startedAt`
- 动作：`play(item)`、`pause()`、`resume()`、`stop()`、`toggle(item)`

2. `frontend/src/components/PlayerBar.tsx`（新增）
- 展示全局播放信息（曲名/歌手/状态/按钮）。
- 放在 `SearchPage.tsx` 顶部提示区域附近。

## 4.2 前端改造
1. `frontend/src/components/ResultTable.tsx`
- 每行新增播放按钮（播放/暂停）。
- 根据 `playerStore.currentItem` + `status` 渲染行级状态。

2. `frontend/src/pages/SearchPage.tsx`
- 挂载 `PlayerBar`。
- 保留当前搜索/下载提示条，不与播放提示冲突。

3. `frontend/src/store/taskStore.ts`
- 不改下载状态机主逻辑。
- 仅增加与播放共存的约束说明（下载不会调用 stop）。

## 4.3 预留（不在 M2.1 实施）
- `frontend/src/api/tauriApi.ts`：预留 `resolvePlayUrl` 声明（先不启用）。
- `src-tauri/src/commands/*`：M2.1 不新增播放命令。
- `sidecar/*`：M2.1 不新增播放 handler。

## 5. 播放状态机（映射到浏览器 audio 事件）

### 5.1 状态定义
- `idle`：无播放上下文
- `buffering`：已设置 src，等待可播放
- `playing`：音频流播放中
- `paused`：用户主动暂停
- `error`：加载/解码/网络失败

### 5.2 事件映射
- 用户动作
  - 点击播放：`idle/paused/error -> buffering`
  - 点击暂停：`playing -> paused`
  - 切歌：`* -> buffering(新曲)`
- audio 事件
  - `canplay`/`playing` -> `playing`
  - `waiting`/`stalled` -> `buffering`
  - `pause`（非 ended）-> `paused`
  - `ended` -> `idle`
  - `error` -> `error`

## 6. 数据模型建议（替换 any）

在 `frontend/src/types`（新增或并入 store）定义：
```ts
export type SearchItem = {
  item_id: string
  source: string
  song_name: string
  singers: string
  album: string
  duration: string
  file_size: string
  download_url: string
  ext: string
  work_dir: string
  raw?: unknown
}
```

原因：
- 当前后端 `dto.rs` 已有明确字段，前端继续 `any` 不利于 M2 稳定性。

## 7. 错误模型（贴合当前用户体验）

### 7.1 前端语义错误码
- `PLAY_URL_EMPTY`
- `PLAY_NOT_SUPPORTED_BY_SOURCE`
- `PLAY_NETWORK_TIMEOUT`
- `PLAY_HTTP_403`
- `PLAY_HTTP_404`
- `PLAY_DECODE_ERROR`
- `PLAY_UNKNOWN`

### 7.2 文案策略
- 不显示底层堆栈。
- 文案示例：
  - "该音源暂不支持在线播放，请切换音源或先下载"
  - "当前链接已失效，请重新搜索后播放"

## 8. 与 M1 组件协同设计

### 8.1 与搜索协同
- 搜索期间禁止重复触发播放不是必须。
- 但建议：新搜索完成后，若当前播放条目不在新列表中，不强制停止（减少干扰）。

### 8.2 与下载协同
- 下载任务与播放互不抢占状态位。
- `taskStore` 仍只管理下载；`playerStore` 只管理播放，避免状态耦合。

### 8.3 与调试日志协同
- `playerStore` 复用 `taskStore.pushDebug` 风格输出，便于排查。
- 事件示例：`play_start`、`play_buffering`、`play_error`、`play_stop`。

## 9. 性能与资源

1. 单实例播放器
- 全局仅一个 `HTMLAudioElement`，避免多实例占用。

2. 资源释放
- 切歌/停止时清理旧事件监听，避免内存泄漏。

3. 首次出声目标
- P50 < 1.5s，P95 < 4s（以网络条件允许为前提）。

## 10. 是否升级到代理流（B 方案）判定标准

触发任一即进入 M2.3：
1. 主力音源直连播放失败率 > 20%。
2. 有效样本下，`HTTP 403/401` 占失败原因 > 50%。
3. 用户反馈"可下载但不可播"集中发生在同一音源。

## 11. 测试与验收（结合当前工程）

### 11.1 手工验收用例
1. 搜索后点击播放，1 秒内看到 `buffering`。
2. 缓冲完成后进入 `playing` 并可听到声音。
3. 播放中点击下载，下载任务正常创建并更新进度。
4. 切换另一首时，上一首停止、下一首进入 buffering。
5. 无效 URL 时显示错误文案，不出现界面假死。

### 11.2 回归范围
- `search_music` 调用与结果展示不回归。
- `start_download/cancel_download` 不回归。
- Debug 日志区域可看到播放链路日志。

## 12. 实施计划（建议）

### Sprint 1（M2.1）
- 前端直连播放闭环（store + bar + table 按钮 + 状态文案）。
- 完成 11.1 的 1~4 条。

### Sprint 2（M2.2）
- 错误语义化、降级文案、重试策略。
- 完成 11.1 第 5 条及回归测试。

### Sprint 3（M2.3，可选）
- 根据失败率评估是否实施代理流。

## 13. 明确不做
- 不在 M2 实现本地文件读取播放。
- 不在 M2 引入复杂音频 SDK。
- 不在 M2 修改下载协议与 sidecar 下载事件结构。

## 14. 评审待确认事项
1. M2.1 是否接受仅直连 URL 的覆盖率（先上线再统计）。
2. 错误提示语气与文案风格是否统一中文。
3. 是否在 M2.2 引入最小埋点（播放成功率、首包耗时）。
