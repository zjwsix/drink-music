# M2 TECH DESIGN v3（播放器方案详细设计，基于 M1 代码）

> 说明：本文件是 `M2-TECH-DESIGN-v2.md` 的播放器子方案深化版，不涉及编码实现。

## 1. 设计目标（播放器子系统）

在现有 M1 工程中新增"搜索结果试听"，要求：
1. 点击即有反馈（<=1s 显示 buffering）。
2. 支持边缓冲边播放。
3. 与下载任务并行，不互相阻塞。
4. 对音源差异有可观测、可降级策略。

## 2. M1 代码现状映射

当前可复用点：
- 搜索结果已有 `download_url`、`source`、`ext`、`duration`、`raw`（见 `src-tauri/src/models/dto.rs`、`sidecar/handlers/search_handler.py`）。
- 结果表入口已具备每行 action 区（见 `frontend/src/components/ResultTable.tsx`）。
- 页面已有全局提示区与 store 驱动刷新机制（见 `frontend/src/pages/SearchPage.tsx`、`frontend/src/store/taskStore.ts`）。

当前缺口：
- 没有播放 store（仅有下载 store）。
- 没有统一 audio 生命周期管理（事件监听、切歌释放、错误归一）。
- 前端结果类型仍偏弱（`any[]`）。

## 3. 开源实现调研与取舍（必须说明）

## 3.1 候选 A：原生 HTMLAudioElement（无第三方播放器）
参考：
- MDN `canplay` / `playing` / `waiting` / `stalled` 事件文档
  - https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/canplay_event
  - https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/playing_event
  - https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/waiting_event
  - https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/stalled_event

结论：
- 作为 M2.1 主方案最合适。
- 优点：依赖最少、与当前 React + Tauri 架构耦合最低、可快速落地并验证音源可播率。
- 风险：音源对 header/cookie 敏感时可能失败。

## 3.2 候选 B：react-h5-audio-player（UI 组件）
参考：
- https://github.com/lhz516/react-h5-audio-player

可借鉴点：
- 组件化 UI 与标准媒体事件映射（`onPlay/onPause/onWaiting/onError`）。
- 支持 MSE 扩展配置（文档有 `mse` 相关能力）。

结论：
- 可用于 M2.2 UI 增强，但不建议 M2.1 一开始就引入。
- 原因：当前项目 UI 很轻，先验证播放链路，再决定是否引入额外 UI 依赖。

## 3.3 候选 C：howler.js（音频引擎）
参考：
- https://github.com/goldfire/howler.js

可借鉴点：
- 抽象统一 API、WebAudio + HTML5 fallback、错误处理更工程化。

结论：
- 当前不作为首选。
- 原因：M2 需求是"搜索结果试听"，不是复杂音频引擎场景；howler 增加依赖面和迁移成本。

## 3.4 候选 D：hls.js（仅 HLS/m3u8 场景）
参考：
- https://github.com/video-dev/hls.js

可借鉴点：
- 在不支持原生 HLS 的环境可通过 MSE 播放 `.m3u8`。

结论：
- 作为条件性增强，不在 M2.1 默认引入。
- 触发条件：若结果中出现稳定的 HLS URL 且原生播放失败占比高。

## 3.5 最终选型
- M2.1：A（原生 HTMLAudioElement）
- M2.2：在 A 基础上增强 UI，必要时评估 B
- M2.3：根据统计数据决定是否引入 D（hls.js）或后端代理流

## 4. 播放器架构详细设计（贴当前代码）

## 4.1 模块拆分

1. `frontend/src/store/playerStore.ts`（新增）
- 管理播放器状态与动作。
- 对外暴露：
  - `play(item)`
  - `pause()`
  - `resume()`
  - `stop()`
  - `toggle(item)`

2. `frontend/src/services/audioEngine.ts`（新增）
- 单例 `HTMLAudioElement` 封装层。
- 负责：
  - 绑定/解绑媒体事件
  - `src` 切换
  - 错误对象标准化
  - 资源释放（切歌/停止）

3. `frontend/src/components/PlayerBar.tsx`（新增）
- 展示当前播放曲目、状态、操作按钮。

4. 现有文件改造
- `frontend/src/components/ResultTable.tsx`
  - 每行新增播放按钮与播放状态图标/文本。
- `frontend/src/pages/SearchPage.tsx`
  - 挂载 `PlayerBar`，保持与下载提示并存。

## 4.2 数据结构

```ts
type PlayerStatus = 'idle' | 'buffering' | 'playing' | 'paused' | 'error'

type PlayItem = {
  item_id: string
  source: string
  song_name: string
  singers: string
  duration: string
  ext: string
  download_url: string
}

type PlayerState = {
  status: PlayerStatus
  currentItem?: PlayItem
  errorCode?: string
  errorMessage?: string
  bufferingSince?: number
}
```

说明：
- `PlayItem` 直接来自当前搜索结果字段，不新增后端契约。

## 4.3 状态机（详细）

状态迁移：
- `idle --PLAY(item)--> buffering`
- `buffering --CANPLAY/PLAYING--> playing`
- `playing --PAUSE--> paused`
- `paused --RESUME--> playing`
- `playing/paused/buffering --STOP--> idle`
- `* --ERROR--> error`
- `error --PLAY(item)--> buffering`

关键约束：
- 全局只允许一个 active item。
- `PLAY(another item)` 等价于 `STOP(old)` + `PLAY(new)`。

## 4.4 事件绑定规范

绑定事件：
- `loadstart`：进入 buffering（并记录开始时间）
- `waiting`/`stalled`：进入 buffering
- `canplay`/`playing`：进入 playing
- `pause`：若非 ended 触发，进入 paused
- `ended`：进入 idle
- `error`：进入 error（映射错误码）

防抖要求：
- 同一状态不重复触发 UI 刷新（避免日志与渲染噪音）。

## 5. URL 播放策略详细设计

## 5.1 主路径（M2.1）
- 直接 `audio.src = item.download_url`。
- 调用 `audio.play()`，捕获 Promise 异常（自动播放策略/权限限制/加载失败）。

## 5.2 URL 预校验（轻量）
播放前仅校验：
- 非空
- 协议是 `http/https`

不做 HEAD 探测（M2.1 不增加延迟与跨域复杂性）。

## 5.3 错误归一与用户文案

错误归一表：
- URL 空：`PLAY_URL_EMPTY`
- `play()` Promise reject：`PLAY_START_REJECTED`
- 媒体错误 `MEDIA_ERR_NETWORK`：`PLAY_NETWORK_ERROR`
- 媒体错误 `MEDIA_ERR_DECODE`：`PLAY_DECODE_ERROR`
- 其他：`PLAY_UNKNOWN`

文案示例：
- "链接不可播放，请重新搜索或切换音源"
- "当前音源不支持在线播放，可先下载"

## 5.4 与下载链路的关系

- 播放不依赖下载任务状态。
- 下载按钮逻辑保持现状（`taskStore.doDownload`），不读取 `playerStore`。
- 二者唯一共享对象是搜索结果 `item`。

## 6. 质量与观测设计

## 6.1 指标（M2 必须记录）
- `play_attempt_total`
- `play_success_total`
- `play_error_total`
- `buffering_to_playing_ms`
- `play_source_failure_rate[source]`

采集方式：
- 先写入 debug log（沿用 `taskStore.pushDebug` 风格）。
- 后续再决定是否持久化上报。

## 6.2 成功阈值
- 首次状态反馈（buffering）<= 1s
- P50 出声时间 <= 1.5s
- 主力音源播放成功率 >= 80%

若低于阈值：进入 M2.3（代理流/hls.js 评估）。

## 7. 兼容性与风险控制

1. 音源鉴权/时效
- 风险：URL 可下载但不可直播。
- 策略：错误提示 + 换源建议；统计失败源头。

2. 编码问题
- 风险：中文提示乱码影响体验。
- 策略：M2 播放文案文件统一 UTF-8（无 BOM），并加入回归项。

3. 资源泄漏
- 风险：多次切歌后事件监听累积。
- 策略：`audioEngine` 统一管理绑定与 teardown。

## 8. 设计结论

- 在当前 M1 架构下，最优路径是：
  1) 先用原生 `HTMLAudioElement` 打通试听闭环；
  2) 用开源方案经验（react-h5-audio-player/howler/hls.js）指导事件模型与后续演进；
  3) 用真实失败率数据决定是否升级到更重方案。

这条路径改动最小、风险可控，且与现有 React + Tauri + sidecar 责任边界一致。
