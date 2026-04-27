# M2-DETAIL-DESIGN

## 0. 文档说明
本文件合并以下最新版本文档，作为 M2 单一设计基线：
- 评审文档：`M2-DESIGN-REVIEW-v3.md`
- 技术细化：`M2-TECH-DESIGN-v4.md`
- UI 补充参考：`M2-PLAYER-UI-DESIGN-v1.md`
- UI 原型基线：`M2-player-ui-prototype.html`

目标：在 M1 基础上实现“搜索结果在线试听（边缓冲边播）”，并保证与现有搜索/下载能力并行稳定。
补充：M2 第二小阶段新增“歌词同步展示 + 歌曲详情弹层（封面点击打开）”。

## 1. 项目基线与边界

### 1.1 当前技术栈（M1）
- Frontend: React 18 + Vite + TypeScript + `@tauri-apps/api`
- Desktop: Tauri 1.6（Rust）
- Sidecar: Python + musicdl

### 1.2 已有能力
- 搜索链路：`search_music` -> sidecar `search_handler`
- 下载链路：`start_download` + `download_event`
- 搜索结果字段包含播放所需：`download_url/source/song_name/singers/ext/duration`

### 1.3 M2 范围
In Scope:
- 搜索结果播放/暂停/切歌
- 全局迷你播放器
- 播放状态与错误反馈
- 歌词展示（有歌词则随播放同步，无歌词不展示歌词时间轴）
- 点击播放区封面打开歌曲详情弹层，默认展示歌词

Out of Scope:
- 本地文件读取播放
- 播放列表/收藏/历史
- 音效增强

## 2. 方案选型与开源参考

### 2.1 候选
- 原生 `HTMLAudioElement`（M2.1 主选）
- `react-h5-audio-player`（M2.2 UI 增强备选）
- `howler.js`（引擎备选）
- `hls.js`（HLS 条件增强）

### 2.2 最终策略
- M2.1：原生 `HTMLAudioElement` 直连 `download_url`
- M2.2：错误语义化与 UI 打磨，可选轻量探测
- M2.3：若失败率/超时率超阈值，再评估代理流或 HLS 增强

### 2.3 播放器分层策略（明确说明）
- M2 当前实现层：前端（TypeScript）播放器，不在 M2.1 下沉到 Tauri/Rust。
- 说明：前端 `HTMLAudioElement` 已可调用系统媒体能力，能满足“搜索结果试听”阶段目标。
- 后续下沉方向：当触发条件满足时，将播放链路部分能力下沉到 Tauri（如流代理、鉴权透传、统一音频会话管理）。

## 3. 架构设计（落到现有代码）

### 3.1 新增模块
- `frontend/src/store/playerStore.ts`
- `frontend/src/services/audioEngine.ts`
- `frontend/src/components/PlayerBar.tsx`
- `frontend/src/services/lyricService.ts`（歌词加载与 LRC 解析）

### 3.2 现有模块改造
- `frontend/src/components/ResultTable.tsx`：行内播放控制与状态
- `frontend/src/pages/SearchPage.tsx`：挂载底部 PlayerBar + 透传歌词状态
- `frontend/src/store/taskStore.ts`：保持下载职责不变

重新搜索后的播放行为约束：
- 用户发起新搜索后，若当前播放项不在新结果列表中：
  1. 播放不中断（保持连续试听体验）。
  2. 底部播放器继续展示当前播放信息。
  3. 结果表不再显示该行高亮（因为该行已不在当前结果集）。
- 用户手动停止或切歌后，状态回归当前搜索结果上下文。

### 3.3 刷新机制（固定协议）
- 与 M1 外部 store 风格一致。
- `taskStore` / `playerStore` 统一派发：`drink-music-store-changed`。
- `SearchPage` 订阅该事件触发局部刷新。

### 3.4 后端策略
- M2.1 不改 Rust/sidecar 播放协议。
- 仅使用搜索结果既有 `download_url`。
- M2.2/M2.3 视数据结果决定是否新增 Tauri 播放相关 command（例如流代理/播放 URL 解析）。
- 歌词能力当前全部在前端实现，不新增 Rust/sidecar 协议字段。

### 3.5 歌词解析策略（M2 第二小阶段）
- 解析优先级（从高到低）：
1. 搜索结果 `item.raw` 内嵌歌词文本字段：`lyric/lyrics/lrc/...`
2. 搜索结果 `item.raw` 歌词 URL 字段：`lyric_url/lrc_url/...`
3. 由 `download_url` 推导外置同名 `.lrc` 并请求
4. FLAC 内嵌歌词解析：读取音频头部并解析 `VORBIS_COMMENT`

- LRC 解析规则：
1. 支持多时间标签同一行（如 `[00:10.00][00:20.00]...`）
2. 按时间升序排序并去重
3. 仅当存在有效时间标签时进入“同步歌词”模式

- FLAC 内嵌歌词规则：
1. 通过 `Range: bytes=0-262143` 读取头部数据
2. 解析 `fLaC` metadata blocks，定位 block type `4` (`VORBIS_COMMENT`)
3. 提取字段：`LYRICS/LYRIC/LRC/SYNCEDLYRICS/UNSYNCEDLYRICS/...`
4. 提取文本复用 LRC 解析器；无时间标签则视为“无可同步歌词”

- 失败降级：
1. 任一歌词来源失败不影响播放主链路
2. 进入 `lyricStatus=empty/error`，详情弹层仅展示歌曲信息
3. 不显示歌词时间轴样式，避免误导

## 4. 播放器状态机与时序

### 4.1 状态
- `idle`
- `buffering`
- `playing`
- `paused`
- `error`

歌词子状态（并行）：
- `lyric_idle`
- `lyric_loading`
- `lyric_ready`
- `lyric_empty`
- `lyric_error`

### 4.2 关键迁移
- `PLAY(item)` -> `buffering`
- `AUDIO_PLAYING` -> `playing`
- `PAUSE` -> `paused`
- `BUFFERING_TIMEOUT`（默认 >8s 无 `playing`）-> `error` (`PLAY_NETWORK_TIMEOUT`)
- `RETRY`（同 item）-> `buffering`
- `RETRY_EXHAUSTED` -> `error`
- `STOP` -> `idle`

超时参数化策略：
- 配置项：`play_buffering_timeout_ms`
- 默认值：`8000`
- 允许范围：`5000 ~ 15000`
- 超出范围按边界值裁剪，避免异常配置导致误判。

### 4.3 时序约束
- 全局单实例 `HTMLAudioElement`
- 新曲抢占旧曲
- `taskStore` 与 `playerStore` 分域管理

## 5. 并发与重试竞态控制

### 5.1 会话机制
- 使用 `playSessionId`（递增）
- 仅消费当前会话回调，丢弃过期回调

### 5.2 重试规则（固定）
- 每会话最多自动重试 1 次，退避 500ms
- 仅对 `PLAY_NETWORK_ERROR`/`PLAY_NETWORK_TIMEOUT` 自动重试
- 以下错误不自动重试：
  - `PLAY_URL_EMPTY`
  - `PLAY_DECODE_ERROR`
  - `PLAY_NOT_SUPPORTED_BY_SOURCE`
  - `PLAY_START_REJECTED`

网络离线短路规则：
- 若检测到 `navigator.onLine === false`，不执行自动重试，直接进入 `error` 并提示“当前网络离线，请恢复网络后重试”。

### 5.3 暂停/切歌规则
- `PAUSE`：冻结 buffering/timeout 计时，不触发自动重试
- `RESUME`：恢复计时
- `SWITCH/STOP`：取消旧会话重试定时器

## 6. 错误模型与降级

### 6.1 语义错误码
- `PLAY_URL_EMPTY`
- `PLAY_START_REJECTED`
- `PLAY_NETWORK_ERROR`
- `PLAY_NETWORK_TIMEOUT`
- `PLAY_DECODE_ERROR`
- `PLAY_NOT_SUPPORTED_BY_SOURCE`
- `PLAY_UNKNOWN`

### 6.2 去重口径
- 单 `playSessionId` 最多记录 1 次失败
- 同会话 `play()` reject 与后续 `audio error` 仅记首个失败

### 6.3 降级动作
1. 自动重试（满足条件时）
2. 重试失败后提示切换音源
3. 单会话同音源连续失败 >=2 次，提示“建议先下载”
4. 不自动切换音源，由用户显式选择

### 6.4 `PLAY_START_REJECTED` 恢复流程
- 文案：`播放启动失败，请点击继续播放`
- 在 `PlayerBar` 显示 `继续播放` 主按钮（用户手势触发）

## 7. UI 详细设计

### 7.1 总体结构
- 列表行内轻控制 + 固定底部迷你播放器

### 7.2 列表行
- 每行显示：`播放/暂停/缓冲中`
- 当前播放行高亮
- 错误行简短提示

### 7.3 底部迷你播放器
- 左：曲名/歌手/音源
- 中：播放暂停/停止/重试（条件显示）
- 右：进度条与时间（M2.1 可简化）
- 左侧封面区域可点击，打开歌曲详情弹层（默认歌词视图）

流式进度展示口径：
- 若可获取总时长（`duration` 有效）：显示 `current / duration`，进度条可更新。
- 若总时长未知（直播流/源未返回）：显示 `current / --:--`，进度条仅显示已播比例动画，不提供拖动。
- M2.1 默认不支持 seek 拖动；M2.2 再评估按音源能力开放。

### 7.4 响应式
- 桌面：三段式
- 平板：两行
- 手机：大点击区 + 精简信息

### 7.7 歌曲详情弹层与歌词动效（新增）
- 触发方式：点击底部播放器封面区域。
- 默认内容：歌词区优先，其次歌曲元数据（歌名/歌手/专辑/时长）。
- 同步机制：依据 `currentTimeSec` 计算当前激活歌词行，自动滚动到可视中心。
- 动效要求：
1. 当前行高亮（颜色/字重增强）
2. 邻近行半透明过渡
3. 使用 `opacity + transform` 过渡实现淡入淡出

无歌词展示规范：
- 当 `lyricStatus in (empty,error)` 或歌词无有效时间标签时：
1. 不渲染歌词时间轴列表
2. 仅展示歌曲详细信息卡片
3. 底部状态文案提示“未检测到可用歌词”

### 7.5 防遮挡约束
- 内容容器需预留 `padding-bottom >= PlayerBar高度 + 12px`
- 下载区/日志区末行必须可见

### 7.6 M2 UI 目标基线（已确认）
- 目标原型文件：`M2-player-ui-prototype.html`
- 该原型作为 M2 UI 实现对齐基线，前端实现阶段需保持以下关键特征：
  1. 搜索结果行内具备 `播放/暂停/缓冲中/失败` 状态表达。
  2. 固定底部迷你播放器采用主流播放器按钮样式（圆形主控按钮 + 图标化暂停/播放）。
  3. 底部播放器左侧包含歌曲封面区域。
  4. 当前播放行高亮，且与底部播放器状态一致。
  5. 响应式场景下不遮挡主操作区。

实现一致性要求：
- 若后续实现与原型存在差异，需在 PR 或变更说明中列出“差异清单 + 原因 + 影响评估”。

原型对齐分级：
- P0（必须对齐）：
  1. 行内播放状态表达（播放/暂停/缓冲中/失败）
  2. 固定底部迷你播放器结构
  3. 主流圆形主控按钮样式
  4. 左侧歌曲封面区域
- P1（可调整）：
  1. 间距、字号、色值微调
  2. 非关键动效与阴影
  3. 次级信息排版细节

## 8. 可观测性与升级口径

### 8.1 指标
- `play_attempt_total`
- `play_success_total`
- `play_error_total`（去重后）
- `play_timeout_total`
- `buffering_to_playing_ms`
- `source_failure_rate`

指标计算口径（固定）：
- `play_attempt_total`：按 `playSessionId` 去重计数（每个会话计 1 次尝试）。
  - 计数起点：用户触发 `PLAY(item)` 且 `download_url` 校验通过时。
- `play_success_total`：会话内首次进入 `playing` 计成功 1 次。
- `play_error_total`：会话内首个失败事件计 1 次（与 6.2 去重口径一致）。
- `source_failure_rate`（按音源）：`该音源失败会话数 / 该音源总尝试会话数`。
- 自动重试不额外增加 attempt 分母（仍归属原会话）。

### 8.2 统计窗口
- 主窗口：最近 7 天滚动
- 最小样本：单音源 `play_attempt_total >= 30`

时区口径：
- 日分桶统一使用“客户端本地时区”的自然日（`YYYY-MM-DD`）。
- 同一设备统计与展示均按本地时区解释，不做跨时区合并。

### 8.3 数据落盘
- M2.1 指标本地持久化到 `localStorage`（按天分桶）
- 启动时加载，运行时增量写入
- 仅保留最近 7 天，超期清理
- 本地存储不可用时回退内存并提示“临时数据”
- 若写入触发配额超限：先淘汰最旧日期桶再重试一次；仍失败则回退内存并记录一次告警日志。

存储 key 与版本策略：
- 存储 key：`drink_music_m2_metrics_v1`
- 建议结构：
  - `version: 1`
  - `buckets: { 'YYYY-MM-DD': { attempts, success, error, timeout, bySource } }`
  - `updated_at`
- 版本不匹配或数据损坏时：清空并重建，不阻塞主流程。

### 8.4 升级 M2.3 触发
- 主力音源失败率 > 20%（满足样本）
- 或主力音源超时率 > 15%（满足样本）
- 可选：启用探测后，`403/401` 占比 > 50%

“主力音源”定义口径（固定）：
- 默认主力音源集合：`NeteaseMusicClient`、`QQMusicClient`、`KuwoMusicClient`。
- 若后续扩展音源，按最近 7 天 `play_attempt_total` 排名前 3 的音源作为动态主力集合（需满足最小样本门槛）。
- 评审与看板中必须标注“使用固定集合”或“使用动态集合”。

### 8.5 探测口径（M2.2）
- 仅首播失败后触发探测（非每次预探测）
- 探测超时 1500ms
- 单会话最多探测 1 次
- 全局并发上限 2
- 探测跨域失败归类 `PROBE_UNAVAILABLE`，不得归类为 `403/401`

`PROBE_UNAVAILABLE` 用户文案（统一）：
- “当前音源播放诊断不可用（网络或跨域限制），建议直接重试、切换音源或先下载。”

探测结果优先级规则：
- 探测结果必须绑定 `playSessionId`。
- 若探测返回时会话已切换（session 过期），该结果直接丢弃，不得覆盖当前 UI 状态与错误提示。

### 8.6 下沉到 Tauri 的触发条件（新增）
- 若连续两个统计窗口满足以下任一条件，进入“下沉设计评审”：
  1. 主力音源失败率 > 20%（满足样本）
  2. 主力音源超时率 > 15%（满足样本）
  3. `PROBE_UNAVAILABLE` 占比持续偏高，导致前端无法稳定诊断
- 下沉目标优先级：
  1. Tauri 流代理（统一 header/cookie/超时策略）
  2. 播放可观测性增强（更稳定的错误分类）
  3. 统一播放会话管理（必要时）

## 9. 验收标准

1. 点击播放 <=1s 出现 buffering 反馈
2. 正常播放/暂停/切歌
3. 失败有明确文案，无“卡死感”
4. 下载流程无回归
5. 中文文案无乱码
6. 异常样本覆盖：
- 过期 URL
- 空 URL
- 长 buffering 无 playing
- 解码失败样本
- 切歌后旧会话重试不触发
7. GUI 非阻塞验收：
- 播放进行中可继续输入搜索关键词并触发搜索
- 播放进行中列表滚动与按钮点击无明显卡顿
- 播放进行中可正常创建下载任务并接收下载进度事件
8. 歌词与详情验收（新增）：
- 点击底部封面可打开歌曲详情弹层
- 有歌词时，歌词随播放时间同步高亮并自动滚动
- 歌词行高亮切换具备淡入淡出效果
- 无歌词（或解析失败）时不展示歌词时间轴，仅展示歌曲详情
- FLAC 内嵌歌词样本（含 LRC 时间标签）可解析并同步展示

## 10. 实施顺序（设计结论）
1. M2.1：直连播放最小闭环
2. M2.2：错误语义化 + UI 打磨 + 可选探测
3. M2.3：按数据决定是否代理流/HLS

## 11. 评审决策项
1. 是否确认 M2.1 不引入第三方播放器依赖
2. 是否确认底部迷你播放器为最终形态
3. 是否确认 `playSessionId + 会话绑定重试定时器` 为竞态控制主机制
4. 是否确认 `失败率20% + 超时率15%` 为升级阈值
5. 是否确认 M2.2 探测及 `PROBE_UNAVAILABLE` 归类口径

## 12. 歌单持久化设计（并入主文档）

### 12.1 目标与范围
- 目标：为 M2 歌单功能提供本地持久化能力，支持歌单与歌单内歌曲的增删改查。
- 范围：
1. 歌单实体持久化（新增、重命名、删除、列表查询）
2. 搜索结果添加到指定歌单（去重、顺序维护）
3. 歌单内歌曲列表查询与移除
- 非范围：
1. 云同步/跨设备同步
2. 共享歌单
3. 在线协同编辑

### 12.2 技术选型结论
- 方案：`Tauri(Rust) + SQLite` 本地数据库。
- 前端策略：仅通过 `invoke` 调用 Rust 命令，不直接写本地文件。
- 选型理由：
1. 结构化数据 + 关系约束（playlist 与 tracks）天然适配 SQLite。
2. 支持事务、索引、唯一约束，能稳定处理去重和顺序更新。
3. 后续可扩展最近播放、收藏、标签与统计，不需要重做存储层。

### 12.3 数据库位置与命名
- 建议路径：`app_data_dir/drink-music/data/app.db`
- 目录不存在时自动创建。
- 首次启动自动初始化 schema。

### 12.4 数据模型（v1）

`playlists`：
- `id` TEXT PRIMARY KEY
- `name` TEXT NOT NULL
- `created_at` INTEGER NOT NULL
- `updated_at` INTEGER NOT NULL
- `is_deleted` INTEGER NOT NULL DEFAULT 0
- 约束：`CHECK(length(trim(name)) > 0)`
- 索引：`idx_playlists_updated_at(updated_at DESC)`

`playlist_tracks`：
- `id` TEXT PRIMARY KEY
- `playlist_id` TEXT NOT NULL
- `track_uid` TEXT NOT NULL
- `track_json` TEXT NOT NULL
- `position` INTEGER NOT NULL
- `created_at` INTEGER NOT NULL
- 外键：`playlist_id -> playlists(id) ON DELETE CASCADE`
- 唯一约束：`UNIQUE(playlist_id, track_uid)`
- 索引：`idx_playlist_tracks_playlist_pos(playlist_id, position ASC)`

### 12.5 DDL（初始化脚本）
```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  CHECK(length(trim(name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_playlists_updated_at
ON playlists(updated_at DESC);

CREATE TABLE IF NOT EXISTS playlist_tracks (
  id TEXT PRIMARY KEY,
  playlist_id TEXT NOT NULL,
  track_uid TEXT NOT NULL,
  track_json TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
  UNIQUE(playlist_id, track_uid)
);

CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist_pos
ON playlist_tracks(playlist_id, position ASC);
```

### 12.6 关键字段口径
- `track_uid`：`sha1(source + "|" + song_name + "|" + singers + "|" + album + "|" + download_url)`。
- `track_json`：保存搜索结果 item 的完整快照（JSON 字符串）。
- `position`：从 1 递增；新增默认追加到末尾。

### 12.7 Rust 命令接口契约（Tauri invoke）
歌单管理：
1. `playlist_list() -> Playlist[]`
2. `playlist_create(name: string) -> Playlist`
3. `playlist_rename(id: string, name: string) -> Playlist`
4. `playlist_delete(id: string) -> { id: string, deleted: true }`

歌曲管理：
1. `playlist_tracks(playlist_id: string) -> PlaylistTrack[]`
2. `playlist_add_track(playlist_id: string, track_item: object) -> PlaylistTrack`
3. `playlist_remove_track(playlist_id: string, track_uid: string) -> { removed: boolean }`

批量（可选）：
1. `playlist_add_tracks(playlist_id: string, track_items: object[]) -> { added: number, duplicated: number }`

### 12.8 错误码约定
- `PLAYLIST_INVALID_PARAM`
- `PLAYLIST_NOT_FOUND`
- `PLAYLIST_NAME_CONFLICT`（若启用同名冲突规则）
- `PLAYLIST_TRACK_DUPLICATED`
- `PLAYLIST_DB_ERROR`

用户文案建议：
- 重复添加：`该歌曲已在歌单中`
- 重命名为空：`歌单名称不能为空`
- 数据库异常：`歌单保存失败，请重试`

### 12.9 事务与一致性策略
- 所有写操作必须事务化：新建、重命名、删除、添加歌曲、移除歌曲。
- 删除歌单依赖外键级联清理 `playlist_tracks`。
- `playlist_add_track` 使用查重写入或 `INSERT OR IGNORE + 结果判断`。

### 12.10 命名校验
- `name = trim(name)`
- 长度范围：`1..=64`
- 保留常规字符，仅过滤不可见控制字符。

### 12.11 迁移与版本策略
- 新增 `app_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)`。
- 保存 `schema_version=1`。
- 启动时读取版本并按序执行迁移脚本。

### 12.12 前端接入口径
- 搜索结果行右键：`添加到歌单 -> 指定歌单`。
- 成功 toast：`已添加到歌单「xxx」`。
- 重复 toast：`该歌曲已在歌单中`（不视为失败）。
- 页面初始化先拉歌单列表并缓存到前端 store。

### 12.13 验收清单
- [ ] 新建/重命名/删除歌单可持久化，重启后仍在。
- [ ] 右键添加歌曲到歌单成功，重启后仍可见。
- [ ] 同一歌曲重复添加被拦截且提示明确。
- [ ] 删除歌单后其歌曲记录被级联清理。
- [ ] 数据库异常时 UI 不崩溃并有错误提示。
