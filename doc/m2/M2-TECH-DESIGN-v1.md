# M2 TECH DESIGN v1（概要设计）

## 1. 目标与范围

### 1.1 目标
在现有 drink-music GUI 中新增"搜索结果试听"能力，支持边缓冲边播放，并与现有搜索/下载流程并存。

### 1.2 In Scope
- 搜索结果列表内新增播放能力（播放/暂停/切换）。
- 基于搜索结果 `download_url` 的流式播放。
- 明确状态提示（缓冲中/播放中/暂停/失败）。
- 与下载任务并行运行，不互相阻塞。

### 1.3 Out of Scope
- 本地文件扫描与本地音频库播放。
- 播放列表、历史、收藏。
- 歌词滚动、均衡器、后台媒体键。

## 2. 总体方案

### 2.1 架构决策
优先采用"前端直连播放"，后续按风险引入"sidecar 中转"。

- 方案A（M2 首选）：前端 `<audio>` 直接使用 `download_url`
  - 优点：开发快、改动小。
  - 风险：部分音源可能因时效签名、header/cookie 限制导致失败。

- 方案B（M2 备选/降级增强）：Tauri/sidecar 提供 proxy stream
  - 前端播放内部代理 URL（本地回环端口或 Tauri 资源协议）。
  - 优点：可在服务端补 headers/cookies、统一错误处理。
  - 成本：实现复杂度与测试成本更高。

M2 建议：先落 A，预留 B 的接口扩展点。

### 2.2 关键流程
1. 用户在搜索结果点击"播放"。
2. UI 状态切换为 `buffering`，创建/复用全局播放器。
3. 尝试加载该条目 URL 并自动播放。
4. 成功后进入 `playing`；失败进入 `error` 并提示降级动作（重试/换源/下载）。
5. 如果用户切歌，停止旧播放并启动新条目。

## 3. 模块设计

### 3.1 前端模块
- `PlayerStore`（新增）
  - 管理全局播放状态、当前条目、错误信息、动作。
- `AudioController`（新增）
  - 对 `<audio>` 实例进行封装，订阅事件并回传状态。
- `ResultTable`（已有改造）
  - 每条搜索结果增加"播放/暂停"按钮与状态显示。
- `SearchPage`（已有改造）
  - 顶部展示全局播放状态条。

### 3.2 后端模块（本阶段不强制改动）
- M2.1 可不改 Rust/sidecar。
- 若引入方案B，再新增：
  - Rust command：`resolve_play_url` 或 `open_stream_proxy`
  - sidecar handler：`play_proxy_handler`（可选）

## 4. 状态机设计

### 4.1 播放状态
`idle -> buffering -> playing -> paused -> ended`

错误分支：
- `buffering/playing -> error`

### 4.2 事件驱动
- 用户事件：`PLAY_CLICK`, `PAUSE_CLICK`, `STOP_CLICK`, `SWITCH_TRACK`
- 媒体事件：`canplay`, `playing`, `pause`, `ended`, `error`, `stalled`, `waiting`

### 4.3 状态映射（建议）
- `waiting`/`stalled` => `buffering`
- `playing` => `playing`
- `pause`（非结束）=> `paused`
- `ended` => `ended`
- `error` => `error`

## 5. 数据与接口设计

### 5.1 使用字段（来自现有搜索结果）
- `source`
- `song_name`
- `singers`
- `duration`
- `download_url`
- `ext`

### 5.2 前端内部对象（建议）
```ts
PlayItem {
  item_id: string
  source: string
  song_name: string
  singers: string
  duration?: string
  download_url: string
  ext?: string
}
```

### 5.3 错误分类（前端语义码）
- `PLAY_URL_EMPTY`
- `PLAY_TIMEOUT`
- `PLAY_HTTP_FORBIDDEN`
- `PLAY_HTTP_NOT_FOUND`
- `PLAY_DECODE_FAILED`
- `PLAY_NETWORK_ERROR`
- `PLAY_UNSUPPORTED_SOURCE`

## 6. UI/交互规范

### 6.1 结果表
- 每行新增播放按钮：`播放` / `暂停`。
- 当前播放行高亮或状态标记。
- 播放失败行显示简短错误提示。

### 6.2 全局播放条（搜索页顶部）
- 展示：当前曲名 + 歌手 + 状态。
- 控件：播放/暂停、停止（可选）。
- 缓冲时显示 `正在缓冲...`。

### 6.3 与下载共存
- 播放不阻塞下载。
- 下载不自动打断播放。
- 用户主动切歌时，旧曲停止并切换新曲。

## 7. 降级与容错策略

### 7.1 首选路径
- 直连 `download_url` 流播。

### 7.2 降级路径
- 同曲重试一次（短延迟）。
- 提示用户切换音源。
- 提供"改为下载后播放"提示（本期仅提示，不实现本地播放）。

### 7.3 何时考虑引入代理流
满足以下任一条件时进入 M2.3：
- 主流音源流播失败率 > 20%。
- 首包时间 P95 > 5s 且用户体验差。
- 频繁出现 header/cookie 鉴权失败。

## 8. 验收标准（M2）

### 8.1 功能验收
- 搜索结果可点击播放并出声。
- 支持暂停与恢复。
- 切换歌曲时旧曲停止。
- 播放失败给出明确提示。

### 8.2 体验验收
- 点击播放后 1 秒内出现可见状态反馈（至少 buffering）。
- 发生错误时 1 秒内展示可读文案。
- 页面无"无反馈卡死"感受。

### 8.3 回归验收
- 不影响既有搜索流程。
- 不影响既有下载流程与进度事件显示。

## 9. 风险清单
- 音源 URL 时效短，晚播放可能失效。
- 部分链接需鉴权头，浏览器直连失败。
- 编码与日志文案一致性风险（现有已发现乱码历史）。

## 10. 迭代拆分建议
- M2.1：直连流播最小闭环（状态 + 播放控制）。
- M2.2：错误语义化 + 用户提示优化。
- M2.3：视失败率决定是否上代理流方案。

## 11. 评审结论模板（待填）
- 技术方案：通过 / 有条件通过 / 需重审
- 实施优先级：高 / 中 / 低
- 是否引入代理流：是 / 否（触发条件）
