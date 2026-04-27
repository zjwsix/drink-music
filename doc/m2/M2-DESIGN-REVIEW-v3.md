# M2 DESIGN REVIEW v3（评审主文档）

## 0. 文档定位
本文件整合以下设计稿，形成单一评审入口：
- `M2-TECH-DESIGN-v2.md`（结合 M1 代码基线）
- `M2-TECH-DESIGN-v3.md`（播放器方案详细设计 + 开源参考）
- `M2-TECH-DESIGN-v4.md`（时序图 + 状态迁移）
- `M2-PLAYER-UI-DESIGN-v1.md`（播放器 UI 专项）

## 1. 项目基线与约束

### 1.1 当前技术栈（M1）
- Frontend: React 18 + Vite + TypeScript + `@tauri-apps/api`
- Desktop Shell: Tauri 1.6（Rust）
- Sidecar: Python + musicdl

### 1.2 已有能力
- 搜索链路可用：`search_music` -> sidecar `search_handler`
- 下载链路可用：`start_download` + `download_event`
- 搜索结果字段已有播放所需数据：`download_url/source/song_name/singers/ext/duration`

### 1.3 既有约束
- 前端部分区域仍为弱类型（`any`），需逐步收敛。
- 历史上有中文文案编码问题，M2 文案必须统一 UTF-8（无 BOM）。
- 部分运行环境存在权限限制（GUI/进程），M2 应优先轻依赖方案。

## 2. M2 目标与边界

### 2.1 目标
- 在搜索结果中新增试听能力。
- 支持边缓冲边播放。
- 播放与下载并行，不互相阻塞。

### 2.2 In Scope
- 搜索结果播放/暂停/切歌。
- 全局迷你播放器。
- 播放状态与错误反馈。

### 2.3 Out of Scope
- 本地文件读取播放。
- 播放列表、收藏、历史。
- 歌词滚动、音效增强。

## 3. 方案选型（含开源参考）

## 3.1 候选方案
1. 原生 `HTMLAudioElement`（M2.1 主选）
- 参考：MDN HTMLMediaElement 事件体系

2. `react-h5-audio-player`（M2.2 UI 增强备选）
- 参考：https://github.com/lhz516/react-h5-audio-player

3. `howler.js`（音频引擎备选，不作为 M2.1 首选）
- 参考：https://github.com/goldfire/howler.js

4. `hls.js`（HLS 条件增强）
- 参考：https://github.com/video-dev/hls.js

## 3.2 最终结论
- M2.1 先采用原生 `HTMLAudioElement` 直连 `download_url`。
- 若失败率超阈值，再升级到 M2.3（代理流或 HLS 增强）。

## 4. 架构设计（落到当前代码）

## 4.1 新增模块
1. `frontend/src/store/playerStore.ts`
- 全局播放器状态机与动作管理。

2. `frontend/src/services/audioEngine.ts`
- 单例 audio 引擎，封装媒体事件、资源释放、错误归一。

3. `frontend/src/components/PlayerBar.tsx`
- 固定底部迷你播放器 UI。

## 4.2 现有模块改造
1. `frontend/src/components/ResultTable.tsx`
- 行内新增播放控制与状态展示。

2. `frontend/src/pages/SearchPage.tsx`
- 挂载 `PlayerBar`，与搜索/下载提示并存。

3. `frontend/src/store/taskStore.ts`
- 保持下载职责不变；与 `playerStore` 解耦。

4. `frontend/src/pages/SearchPage.tsx`（渲染机制补充）
- 保持当前 M1 的外部 store 方案，固定采用单一事件协议：`drink-music-store-changed`。
- `playerStore` 与 `taskStore` 在状态变更后均派发同一事件，`SearchPage` 订阅该事件触发局部刷新。
- M2.2 可评估迁移到 `useSyncExternalStore`，但 M2.1 先保证与现有模式一致。

## 4.3 后端改动策略
- M2.1 不改 Rust/sidecar 播放协议。
- 仅使用搜索结果现有 `download_url`。

## 5. 播放器状态机

状态：
- `idle`
- `buffering`
- `playing`
- `paused`
- `error`

关键规则：
- 全局单实例播放器。
- 新曲播放会抢占旧曲。
- `taskStore` 与 `playerStore` 分域管理。

## 6. 时序设计

### 6.1 成功播放时序
```mermaid
sequenceDiagram
    participant U as User
    participant RT as ResultTable
    participant PS as playerStore
    participant AE as audioEngine
    participant A as HTMLAudioElement

    U->>RT: 点击播放
    RT->>PS: toggle(item)
    PS->>PS: status=buffering
    PS->>AE: play(url)
    AE->>A: set src + play()
    A-->>AE: canplay/playing
    AE-->>PS: status=playing
```

### 6.2 异常时序
```mermaid
sequenceDiagram
    participant U as User
    participant PS as playerStore
    participant AE as audioEngine
    participant A as HTMLAudioElement

    U->>PS: play(item)
    PS->>AE: play(url)
    A-->>AE: error
    AE-->>PS: status=error + errorCode
```

## 7. UI 设计（主流范式适配）

## 7.1 交互结构
- 列表行内播放按钮（轻操作）。
- 固定底部迷你播放器（全局控制与状态）。

## 7.2 列表行设计
- 每行新增：`播放/暂停/缓冲中`
- 当前播放行高亮。
- 错误行显示简短提示。

## 7.3 底部迷你播放器
- 左：曲名/歌手/音源
- 中：播放暂停/停止/重试（条件显示）
- 右：进度条与时间（M2.1 可简化）

## 7.4 响应式
- 桌面：三段式播放器
- 平板：两行布局
- 手机：大点击区 + 精简信息

## 7.5 防遮挡与布局约束
- 底部迷你播放器为 fixed/sticky 时，内容主容器必须预留底部安全间距（`padding-bottom >= PlayerBar高度 + 12px`）。
- 下载任务区、日志区最后一行必须可滚动到可视区域，不被播放器遮挡。
- 当窗口高度较小时，播放器优先保持单行紧凑态，不覆盖主操作按钮。

## 8. 错误模型与降级

语义错误码：
- `PLAY_URL_EMPTY`
- `PLAY_START_REJECTED`
- `PLAY_NETWORK_ERROR`
- `PLAY_DECODE_ERROR`
- `PLAY_NOT_SUPPORTED_BY_SOURCE`
- `PLAY_NETWORK_TIMEOUT`
- `PLAY_UNKNOWN`

降级策略：
1. 自动重试 1 次（500ms 退避，仅同一 URL，仅当前会话有效）。
2. 重试失败后进入 `error`，显示建议切换音源。
3. 若同音源连续失败（单会话 >=2 次），按钮旁显示“建议先下载”。
4. 不自动切换音源（避免误播），由用户显式选择。

失败判定规则（去重口径）：
- 一次 `playSessionId` 最多计 1 次失败，不可重复累计。
- `play()` Promise reject 与后续 `audio error` 属于同一会话时，按首个失败事件计数。
- `buffering` 超过 8s 且无 `playing`，记为超时失败（`PLAY_NETWORK_TIMEOUT`）。

重试与切歌竞态控制：
- 重试定时器与 `playSessionId` 绑定。
- 发生 `SWITCH/STOP` 时必须取消旧会话的重试定时器。
- 只有当前激活会话允许触发重试。

## 9. 并发与资源管理

1. `playSessionId` 机制
- 仅消费当前会话回调，丢弃过期回调，避免切歌竞态。

2. 资源释放
- 切歌/停止时：`pause + clear src + remove listeners`。

3. 下载并行
- 播放不阻塞下载，不占用下载状态机。

## 10. 质量指标与升级阈值

观察指标：
- `play_attempt_total`
- `play_success_total`
- `play_error_total`（去重后）
- `buffering_to_playing_ms`
- `source_failure_rate`
- `play_timeout_total`

统计窗口定义：
- 主窗口：最近 7 天滚动窗口。
- 最小样本：每音源 `play_attempt_total >= 30` 才参与阈值判定。
- 辅助窗口：单日窗口用于快速告警，不直接触发架构升级。

升级到 M2.3 的触发：
- 主力音源失败率 > 20%（满足最小样本）。
- 或主力音源超时率 > 15%（满足最小样本）。
- （可选）若启用轻量探测接口后，`403/401` 占失败原因 > 50%。

可观测性口径说明：
- M2.1 前端直连模式下，不依赖 HTTP 状态码作为硬条件（浏览器媒体错误事件通常无法稳定暴露状态码）。
- `403/401` 仅在 M2.2 增加“可选轻量探测（HEAD/GET 0-1KB）”且探测成功返回状态码时参与判断。
- 探测跨域失败（CORS/预检失败）必须归类为 `PROBE_UNAVAILABLE`，不得归类为 `403/401`。

## 11. 验收标准（评审版）

1. 点击播放后 <= 1s 出现 buffering 反馈。
2. 能正常播放、暂停、切歌。
3. 播放失败时有明确文案，无“无反馈卡死”。
4. 下载流程不回归。
5. 中文 UI 文案无乱码。
6. 异常样本覆盖并通过：
- 过期/失效 URL
- 空 URL
- 长时间 buffering 无法进入 playing
- 不支持编码/解码失败样本
- 切歌后旧会话重试不再触发

## 12. 实施顺序建议（仅设计视角）

1. M2.1：直连播放最小闭环（状态机 + 行内按钮 + 底部播放器）。
2. M2.2：错误语义化与 UI 打磨 + 可选轻量探测。
3. M2.3：基于数据决定是否引入代理流/hls.js。

## 13. 评审决策项

1. 是否确认 M2.1 不引入第三方播放器依赖。
2. 是否确认底部迷你播放器为最终 UI 形态。
3. 是否确认 `playSessionId` + 会话绑定重试定时器作为竞态控制方案。
4. 是否确认失败率（20%）+ 超时率（15%）作为升级触发条件。
5. 是否确认 M2.2 才引入可选轻量探测，并将跨域探测失败归类为 `PROBE_UNAVAILABLE`。
