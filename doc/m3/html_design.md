# m3/index.html 功能与实现逻辑深度分析

## 1. 文档目标
本文件用于完整分析 `./doc/m3/index.html` 的“当前实现逻辑”，不仅罗列功能，还明确：

1. 各功能如何被实现（函数链路与状态变化）
2. 平台接口字段如何映射到统一 Track 模型
3. 交互事件如何驱动播放上下文与 UI 更新
4. 当前实现的边界行为与潜在风险
5. 重构到 Vue3 + Tauri2 时必须保持的行为一致性

本文件可作为后续重构的“验收基线文档”。

---

## 2. 架构总览

### 2.1 代码形态
- 单文件应用：HTML + CSS + JS（IIFE）
- 状态管理：手写全局 `state` 对象
- 视图更新：手写 DOM 渲染函数（非响应式）
- 数据层：直接 `fetch` 第三方 API
- 播放内核：`<audio>` 元素事件驱动

### 2.2 功能域
1. 搜索域：多源并发搜索、去重、交错排序、加载更多
2. 播放域：详情加载、播放控制、歌词解析高亮、进度与音量
3. 列表域：搜索结果、收藏、自建歌单与播放模式
4. 交互域：键盘快捷键、弹窗、toast、动画特效
5. 本地化域：中英切换与语言持久化

---

## 3. 函数责任矩阵（按实现入口）

### 3.1 基础工具与本地化
- `$(id)`：DOM 查询包装
- `t(k)`：按 `state.language` 取翻译文案
- `showToast(msg)`：统一提示
- `setLanguage(lang)`：语言切换、按钮态、`data-i18n` 刷新、placeholder 更新、语言持久化

实现要点：
- 翻译缺失回退到 `zh`
- 仅持久化语言（`localStorage['pikachu-music-lang']`）

### 3.2 搜索与聚合
- `searchMigu/searchNetease/searchQQ/searchKuwo`：各源搜索
- `searchAllSources(reset)`：聚合调度，统一刷新 UI
- `getInterleavedSearchList()`：按 source 交错排序
- `requestMoreResults()`：加载更多（分页或增加 limit）

实现要点：
- 结果统一入 `state.searchResults`
- `state.trackMap` 负责 `uid` 去重
- reset 时清空结果和去重表

### 3.3 详情加载与播放
- `fetchMiguDetails/fetchNeteaseDetails/fetchQQDetails/fetchKuwoDetails`
- `ensureTrackDetails(track)`：按 source 分发详情请求
- `playTrack(track, context)`：播放主流程
- `togglePlayPause/playNext/playFromList/getActiveList`

实现要点：
- 先渲染基础 UI，再请求详情，再真正播放
- 详情与播放失败时走 toast + 状态回退
- `playContext` 决定切歌行为使用哪条列表

### 3.4 歌词与进度
- `parseLRC(txt)`：解析时间轴
- `renderLyrics()`：渲染歌词 DOM
- `updateLyricsHighlight(time)`：高亮与滚动跟随

实现要点：
- `audio.timeupdate` 同时驱动进度条与歌词高亮
- 滚动定位采用 `scrollTo({ behavior: 'smooth' })`

### 3.5 列表、收藏、歌单
- `isFavorite/updateMainFavButton/toggleFavoriteCurrent`
- `renderMiniSearchList/renderPlaylistList/updatePlaylistInfoLabel`
- `createPlaylist/addCurrentToPlaylist`

实现要点：
- 收藏与歌单都存 Track 对象引用（非快照）
- 右侧 tab 会切换 `playContext.type`

### 3.6 视觉与事件绑定
- `setupParticles()`：背景粒子网络
- `setupRipple()`：点击涟漪
- `setupDOM()`：缓存节点
- `setupEvents()`：统一绑定交互
- `init()`：启动顺序入口

---

## 4. 状态模型与状态迁移

### 4.1 核心状态字段
- 搜索态：`searchKeyword/searchResults/trackMap/searchInProgress/noMoreResults`
- 数据源态：`enabledSources/perSourceLimit/perSourceCurrentLimit/perSourcePage`
- 播放态：`currentTrack/playContext/playMode/isPlaying/muted`
- 歌词态：`lyricLines/currentLyricIndex/lyricsAlt`
- 收藏歌单：`favorites/playlists`
- 本地化：`language`

### 4.2 播放状态机（逻辑层）
1. `Idle`：无可播源或未播放
2. `Loading`：`playTrack` 启动 + 详情加载中
3. `Playing`：`audio.play` 成功，或 `audio` 触发 `play` 事件
4. `Paused`：`audio` 触发 `pause` 事件
5. `Ended`：`audio` 触发 `ended`，自动进入 `playNext`

### 4.3 搜索状态机（逻辑层）
1. `Idle`：未搜索
2. `Searching`：`searchInProgress=true`
3. `Done`：搜索结束，刷新列表
4. `NoMore`：加载更多时新增为 0，置 `noMoreResults=true`

---

## 5. 搜索实现逻辑深挖

### 5.1 聚合调度策略
`searchAllSources(reset)` 的关键步骤：
1. 参数与音源校验
2. reset 分支重置分页/计数/结果池
3. 按启用音源组装 Promise 任务
4. `Promise.all` 并发执行
5. 更新计数、状态、列表
6. 若当前未播放且有结果，自动播放首曲

### 5.2 去重与排序策略
- 去重：`trackMap.has(uid)` 过滤重复
- 排序：先源内按 `displayIndex`，再按固定源顺序交错轮询
- 源顺序固定：`migu -> netease -> qq -> kuwo`

### 5.3 加载更多策略
- 网易：`perSourcePage.netease += 1`
- 其他源：`perSourceCurrentLimit[src] += perSourceLimit`
- 触发点：
  - 按钮点击
  - 左侧迷你结果列表触底
  - 右侧结果列表触底（results tab）

---

## 6. 各平台数据映射与详情逻辑

### 6.1 统一 Track 结构
通用字段：
- 标识：`uid/source/displayIndex/keyword`
- 信息：`title/artist/album/cover`
- 播放：`audioUrl/pageUrl`
- 歌词：`lrc/lrcUrl`
- 质量：`quality/qualityLabel`
- 状态：`detailsLoaded`

### 6.2 咪咕
搜索来源：
- `api.xcvts.cn/api/music/migu`（`gm + num`）

详情来源：
- 同接口（`gm + n + num`）

映射特征：
- `uid` 基于 `kw + n + title + singer`
- 详情返回 `music_url/lrc_url/link`

### 6.3 网易
搜索来源：
- `vkeys` 搜索接口（page + num）

详情来源：
- `meting` 拿可播 URL 与封面
- `vkeys lyric` 拿歌词

映射特征：
- `uid = netease-{songId}`
- 搜索和详情由两个不同服务拼接完成

### 6.4 QQ
搜索来源：
- tang 接口（返回数组或 `{data:[]}`）

详情来源：
- tang 接口 + `mid`

映射特征：
- `uid = qq-{song_mid}`
- 详情中通过 `pickBestPlayUrl` 选可播源
- 若详情失败，不置 `detailsLoaded=true`，保留重试机会

### 6.5 酷我
搜索来源：
- `kw-api` name 查询

详情来源：
- `kw-api` id 查询（`level=zp`）

映射特征：
- `uid = kuwo-{rid}`
- 详情直接返回 `url` 与 `lyric`

---

## 7. 音质判定实现逻辑

### 7.1 当前实际使用
- 主要使用 `inferQualityFromUrl(url)`
- 按后缀判定 lossless
- 否则默认 `320K`

### 7.2 QQ 特殊处理
- `pickBestPlayUrl` 优先级决定标签（LOSSLESS/HQ/STD/LOW）
- 随后又会执行 `inferQualityFromUrl` 兜底并可能覆盖标签

### 7.3 代码遗留
- `neteaseQualityToTag`、`kuwoQualityToTag` 已定义但当前流程基本未作为主判定路径使用

---

## 8. 播放与歌词联动实现逻辑

### 8.1 播放主路径（`playTrack`）
1. 写入 `currentTrack` 与 `playContext`
2. 即刻渲染标题、来源、封面、已有歌词
3. 请求详情补全 `audioUrl/lrc/quality`
4. 设置 `audio.src`
5. 调用 `audio.play()`
6. 依赖 `audio` 事件同步 UI 状态

### 8.2 `audio` 事件绑定逻辑
- `timeupdate`：
  - 更新时间文本
  - 更新进度条比例与手柄位置
  - 更新 `audioLevel`
  - 调用歌词高亮
- `play`：
  - `isPlaying=true`
  - 播放按钮切到暂停符号
- `pause`：
  - `isPlaying=false`
  - 播放按钮切回播放符号
- `ended`：
  - 调用 `playNext('next')`

### 8.3 歌词逻辑
- `parseLRC` 支持 `[mm:ss.xxx]`
- `renderLyrics` 先渲染标题行再渲染歌词
- `updateLyricsHighlight` 基于当前时间定位索引并滚动居中

---

## 9. 列表上下文与切歌行为

### 9.1 播放上下文
`playContext.type` 三态：
- `results`
- `favorites`
- `playlist`

### 9.2 切歌来源
- `getActiveList` 根据 context 返回当前有效列表
- `playNext` 始终基于当前 context 的列表进行计算

### 9.3 播放模式
- `list`：顺序循环
- `single`：当前曲目重播
- `shuffle`：随机选择非当前索引（列表长度 > 1）

---

## 10. 事件到动作映射（关键闭环）

### 10.1 搜索闭环
- 点击搜索/回车
- 更新 `searchKeyword`
- 调用 `searchAllSources(true)`
- 渲染两个列表
- 必要时自动首播

### 10.2 加载更多闭环
- 触发按钮或滚动触底
- 更新分页或 limit
- 调用 `searchAllSources(false)`
- 若无新增，`noMoreResults=true` 并提示

### 10.3 收藏闭环
- 触发收藏按钮
- `favorites` 增删
- 更新主收藏按钮状态
- 重绘右侧列表

### 10.4 歌单闭环
- 创建歌单
- 下拉框加入新选项并选中
- 当前歌曲可加入歌单（重复拦截）
- 切到 playlist tab 可播放该歌单

---

## 11. 持久化与会话行为

### 11.1 当前持久化
- 仅 `language`

### 11.2 当前不持久化
- 搜索结果
- 收藏
- 歌单
- 播放模式
- 音量/静音
- 当前播放上下文

结论：
- 刷新页面后除语言外全部重置

---

## 12. 当前实现的关键边界与风险点

### 12.1 并发与竞态
1. 搜索无请求取消机制  
多个连续搜索可能出现“后发先至”覆盖 UI 的竞态。

2. 自动加载更多无节流  
虽然有 `searchInProgress` 防重入，但滚动触底仍可能频繁触发。

### 12.2 数据一致性
1. 收藏/歌单存对象引用  
Track 后续被详情补全时，收藏和歌单里的同对象会同步变化（这是当前行为）。

2. 播放上下文索引依赖动态列表  
列表内容变化后，`playContext.index` 与可见序可能产生偏移，需要通过 `uid` 查找纠偏。

### 12.3 音质标签一致性
QQ 流程存在“先按接口字段判定，再按 URL 后缀覆盖”的情况，最终标签以最后一次赋值为准。

### 12.4 编码与文案风险
`index.html` 中注释和部分字面量存在历史编码痕迹（源码可见中文乱码片段），重构时应统一 UTF-8 并校正文案。

### 12.5 平台依赖风险
多平台接口属于第三方聚合服务，稳定性、限流、字段变化都可能影响功能。

---

## 13. 重构时必须保持的行为一致性

### 13.1 行为不变项
1. 多源搜索 + 去重 + 交错排序
2. 自动首播
3. 三种播放上下文（results/favorites/playlist）
4. 三种播放模式（list/single/shuffle）
5. 歌词高亮与滚动跟随
6. 两处触底加载更多
7. 快捷键与弹窗互斥规则
8. 收藏与歌单逻辑一致

### 13.2 可优化但需显式确认项
1. 是否保持“收藏/歌单引用同一 Track 对象”的语义
2. 是否增加请求取消与防抖
3. 是否持久化收藏/歌单/播放设置
4. 是否统一音质判定优先级
5. 是否将下载行为从 `window.open` 调整为 Tauri 下载能力

---

## 14. 重构验收清单（实现逻辑级）
- [ ] 所有函数责任在新架构中有明确归属（store/service/component）
- [ ] 搜索 reset 与 load-more 路径状态变化一致
- [ ] `getInterleavedSearchList` 行为一致
- [ ] `playTrack -> ensureTrackDetails -> audio.play` 链路一致
- [ ] `playContext` 驱动切歌逻辑一致
- [ ] `timeupdate` 驱动进度与歌词逻辑一致
- [ ] 收藏/歌单增删后的 UI 刷新时机一致
- [ ] 弹窗打开时快捷键阻断逻辑一致
- [ ] toast 触发时机与语义一致
- [ ] 错误分支不阻断主流程
- [ ] 第三方接口字段映射与容错一致
- [ ] 文案与源码编码统一 UTF-8

---

## 15. 结论
`m3/index.html` 的本质是“手写状态机 + 手写渲染 + 多平台聚合播放”的完整单页系统。  
后续重构不是简单搬 UI，而是要保持“数据流、状态机、事件闭环”三层一致。  
本文件用于约束重构行为，避免出现“看起来像，但交互语义变了”的回归问题。
