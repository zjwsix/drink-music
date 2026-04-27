# M2 TECH DESIGN v4（播放器时序与状态迁移细化）

> 说明：本文件基于 `M2-TECH-DESIGN-v3.md`，仅补充时序图、状态迁移表、异常时序与并发约束。

## 1. 对应 M1 代码边界

- 页面入口：`frontend/src/pages/SearchPage.tsx`
- 搜索结果列表：`frontend/src/components/ResultTable.tsx`
- 下载状态：`frontend/src/store/taskStore.ts`
- 播放新增域（设计中）：`playerStore + audioEngine + PlayerBar`

边界原则：
- `taskStore` 继续只负责下载。
- `playerStore` 只负责播放。
- 两者共享搜索结果 `item`，不共享状态机。
- 与 M1 外部 store 机制保持一致，统一使用 `drink-music-store-changed` 事件触发页面刷新。

## 2. 主流程时序图（播放成功）

```mermaid
sequenceDiagram
    participant U as User
    participant RT as ResultTable
    participant PS as playerStore
    participant AE as audioEngine
    participant A as HTMLAudioElement
    participant UI as PlayerBar

    U->>RT: 点击“播放”
    RT->>PS: toggle(item)
    PS->>PS: 状态=buffering, currentItem=item
    PS->>UI: 通知状态刷新(buffering)
    PS->>AE: play(item.download_url)

    AE->>A: set src + load + play()
    A-->>AE: loadstart/waiting
    AE-->>PS: onBuffering()
    PS-->>UI: 显示“正在缓冲”

    A-->>AE: canplay/playing
    AE-->>PS: onPlaying()
    PS-->>UI: 状态=playing
```

## 3. 切歌流程时序图

```mermaid
sequenceDiagram
    participant U as User
    participant RT as ResultTable
    participant PS as playerStore
    participant AE as audioEngine
    participant A as HTMLAudioElement

    U->>RT: 点击另一首“播放”
    RT->>PS: toggle(newItem)
    PS->>AE: stop(oldItem)
    AE->>A: pause + clear src + cleanup listeners
    PS->>PS: currentItem=newItem, status=buffering
    PS->>AE: play(newItem.download_url)
    AE->>A: load + play()
```

## 4. 异常流程时序图（URL失效/不可播）

```mermaid
sequenceDiagram
    participant U as User
    participant PS as playerStore
    participant AE as audioEngine
    participant A as HTMLAudioElement
    participant UI as PlayerBar

    U->>PS: play(item)
    PS->>AE: play(url)
    AE->>A: set src + play()
    A-->>AE: error
    AE-->>PS: onError(code,message)
    PS->>PS: status=error
    PS-->>UI: 展示“该音源暂不支持在线播放，可先下载”
```

## 5. 状态迁移表（规范）

| 当前状态 | 触发事件 | 条件 | 下一状态 | 动作 |
|---|---|---|---|---|
| `idle` | `PLAY(item)` | `url有效` | `buffering` | 记录 `currentItem`，调用 `audioEngine.play` |
| `idle` | `PLAY(item)` | `url无效` | `error` | `errorCode=PLAY_URL_EMPTY` |
| `buffering` | `AUDIO_PLAYING` | - | `playing` | 清空错误 |
| `buffering` | `AUDIO_ERROR` | - | `error` | 映射错误码+文案 |
| `playing` | `PAUSE` | 用户动作 | `paused` | 调用 `audio.pause()` |
| `playing` | `SWITCH(item)` | item不同 | `buffering` | stop旧曲并play新曲 |
| `playing` | `AUDIO_WAITING` | 网络抖动 | `buffering` | 保持 `currentItem` |
| `paused` | `RESUME` | - | `playing` | 调用 `audio.play()` |
| `paused` | `SWITCH(item)` | item不同 | `buffering` | stop旧曲并play新曲 |
| `buffering` | `BUFFERING_TIMEOUT` | >8s 且无 `AUDIO_PLAYING` | `error` | `errorCode=PLAY_NETWORK_TIMEOUT`，触发重试流程 |
| `error` | `RETRY` | 同item | `buffering` | 重试1次 |
| `error` | `RETRY_EXHAUSTED` | 已达最大重试次数 | `error` | 结束自动重试，提示切换音源/先下载 |
| `error` | `PLAY(item)` | 新item | `buffering` | 切换并重播 |
| `*` | `STOP` | - | `idle` | pause+清src+清监听 |
| `playing` | `AUDIO_ENDED` | - | `idle` | 清 currentItem |

## 6. audioEngine 事件映射表

| HTMLAudio事件 | playerStore事件 | 说明 |
|---|---|---|
| `loadstart` | `AUDIO_BUFFERING` | 进入加载阶段 |
| `waiting` | `AUDIO_BUFFERING` | 播放中卡顿回缓冲 |
| `stalled` | `AUDIO_BUFFERING` | 网络停滞 |
| `canplay` | `AUDIO_CANPLAY` | 可播放（可选直接转 playing） |
| `playing` | `AUDIO_PLAYING` | 已实际出声 |
| `pause` | `AUDIO_PAUSED` | 非 ended 场景 |
| `ended` | `AUDIO_ENDED` | 自然结束 |
| `error` | `AUDIO_ERROR` | 需映射语义错误码 |

## 7. 并发与互斥约束

1. 单实例约束
- 全局只允许一个 `HTMLAudioElement`。
- 新播放请求会抢占旧请求。

2. 竞态处理
- 采用 `playSessionId`（递增序号）机制：
  - `playerStore.play(item)` 生成新的 `sessionId`。
  - `audioEngine` 回调时带回 `sessionId`。
  - 仅处理当前活跃 `sessionId` 的回调，丢弃过期事件。
  - 重试定时器必须与 `sessionId` 绑定，`SWITCH/STOP` 时取消旧会话重试定时器。
  - `PAUSE` 时冻结 buffering/timeout 计时，不触发自动重试；`RESUME` 后恢复计时。

3. 下载并行
- 下载线程与播放线程无共享锁。
- `taskStore` 更新不应触发 `playerStore` 状态变更。

## 8. 错误码映射细化

| 浏览器错误/场景 | 语义错误码 | 建议文案 |
|---|---|---|
| URL为空/非法 | `PLAY_URL_EMPTY` | 播放链接无效，请重新搜索 |
| `MediaError.code=2` | `PLAY_NETWORK_ERROR` | 网络异常，建议重试或切换音源 |
| `MediaError.code=3` | `PLAY_DECODE_ERROR` | 音频解码失败，建议切换音源 |
| `MediaError.code=4` | `PLAY_NOT_SUPPORTED_BY_SOURCE` | 该音源暂不支持在线播放，可先下载 |
| `play()` Promise reject | `PLAY_START_REJECTED` | 播放启动失败，请重试 |
| buffering 超过 8s 无 playing | `PLAY_NETWORK_TIMEOUT` | 缓冲超时，建议重试或切换音源 |
| 其他异常 | `PLAY_UNKNOWN` | 播放失败，请稍后重试 |

失败统计去重规则：
- 一次 `playSessionId` 最多记 1 次失败。
- `play()` reject 与随后 `audio error` 若属于同一会话，只记录首个失败事件。

自动重试规则（固定口径）：
- 每会话最多自动重试 1 次，退避 500ms。
- 仅在错误码为 `PLAY_NETWORK_ERROR` 或 `PLAY_NETWORK_TIMEOUT` 时自动重试。
- `PLAY_URL_EMPTY`/`PLAY_DECODE_ERROR`/`PLAY_NOT_SUPPORTED_BY_SOURCE`/`PLAY_START_REJECTED` 不自动重试。

## 9. 与开源方案的对应关系（说明）

1. 状态机与事件驱动思想
- 参考 `react-h5-audio-player` 的事件回调组织方式（onPlay/onPause/onEnded/onError/onWaiting）。
- 本项目不直接依赖该库，先按同类事件模型实现轻量自定义方案。

2. 引擎抽象边界
- 参考 `howler.js` 的“统一播放控制层”思路，拆出 `audioEngine`，避免 UI 组件直接操纵 media API。
- 本项目暂不引入 howler 依赖，保持栈简单。

3. HLS 扩展路径
- 参考 `hls.js` 的 MSE 扩展方案，作为 M2.3 触发后备选。
- M2.1 不默认引入。

## 10. 验收重点（播放器专项）

1. 可感知反馈
- 点击播放后 <=1s 显示 `buffering`。

2. 状态正确性
- 切歌不串音；暂停/恢复状态准确。

3. 异常可解释
- 失败时出现语义化错误文案，不出现“无反馈”。

4. 与下载共存
- 下载任务创建、进度显示不受播放影响。
- 切歌后旧会话重试不再触发。

## 11. 可观测性与升级口径

1. 指标
- `play_attempt_total`
- `play_success_total`
- `play_error_total`（去重后）
- `play_timeout_total`
- `buffering_to_playing_ms`
- `source_failure_rate`

2. 统计窗口
- 主窗口：最近 7 天滚动窗口。
- 最小样本：单音源 `play_attempt_total >= 30` 才参与升级判断。

数据来源与持久化口径：
- M2.1 指标先落本地持久化（`localStorage`，按天分桶），页面重启后可继续统计窗口。
- 聚合时机：应用启动时加载历史分桶 + 运行时增量写入。
- 仅保留最近 7 天分桶，超期自动清理。
- 若本地存储不可用，回退为内存统计并在 UI 明示“统计为临时数据”。

3. 升级到 M2.3 触发
- 主力音源失败率 > 20%（满足最小样本）。
- 或主力音源超时率 > 15%（满足最小样本）。
- 可选：若启用轻量探测并拿到状态码，`403/401` 占比 > 50%。

4. 探测口径说明
- M2.1 前端直连不依赖 HTTP 状态码作为硬条件。
- M2.2 若增加轻量探测（HEAD/GET 0-1KB），跨域探测失败必须归类 `PROBE_UNAVAILABLE`，不得归类为 `403/401`。

探测执行边界（M2.2）：
- 仅在首播失败后触发探测，不在每次播放前预探测。
- 单次探测超时：1500ms。
- 单会话最多探测 1 次。
- 并发上限：全局 2 个探测任务，超出则排队或丢弃低优先级任务。
- 探测结果只用于诊断与统计，不阻塞用户“重试/切源/下载”操作。

`PLAY_START_REJECTED` 交互恢复流程：
- 文案统一为“播放启动失败，请点击继续播放”。 
- 在 `PlayerBar` 显示 `继续播放` 主按钮（需用户手势触发）。
- 不做自动重试，避免与浏览器/系统播放策略冲突。

## 12. 评审待确认

1. 是否接受 M2.1 先不引入第三方播放器库。
2. 是否接受 `playSessionId` + 会话绑定重试定时器作为并发竞态控制主机制。
3. 是否将 `PLAY_*` 错误码同步纳入后续统一错误规范。
4. 是否接受 7 天滚动窗口 + 最小样本 30 的升级判定口径。
