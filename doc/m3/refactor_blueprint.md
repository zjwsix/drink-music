# m3 重构落地蓝图（文件级）

## 1. 用法
这份蓝图用于把 `refactor_tasklist.md` 落到“具体文件与实现顺序”。

执行顺序：
1. 先按第 2 节建目录和空文件
2. 按第 3 节接口签名先跑通编译
3. 按第 4 节里程碑逐步实现

---

## 2. 建议文件结构

```txt
src/
  modules/
    search/
      api.ts
      mapper.ts
      service.ts
      SearchPanel.vue
      SearchMiniList.vue
    player/
      audio.ts
      lyrics.ts
      quality.ts
      service.ts
      PlayerPanel.vue
      LyricsView.vue
    playlist/
      service.ts
      PlaylistPanel.vue
      PlaylistTabs.vue
      PlaylistModal.vue
    i18n/
      messages.ts
      useI18n.ts
    effects/
      particles.ts
      ripple.ts
  shared/
    types/
      track.ts
      state.ts
    utils/
      time.ts
      guard.ts
  stores/
    app.ts
    search.ts
    player.ts
    playlist.ts
  components/
    ShortcutModal.vue
    AppToast.vue
```

---

## 3. 先定义的接口签名（建议）

## 3.1 类型
`src/shared/types/track.ts`
- `TrackSource = 'migu' | 'netease' | 'qq' | 'kuwo'`
- `Track`
- `PlayMode = 'list' | 'single' | 'shuffle'`
- `PlayContextType = 'results' | 'favorites' | 'playlist'`
- `PlayContext`

## 3.2 搜索 API
`src/modules/search/api.ts`
- `searchMigu(kw: string, limit: number): Promise<Track[]>`
- `searchNetease(kw: string, page: number, num: number): Promise<Track[]>`
- `searchQQ(kw: string, limit: number): Promise<Track[]>`
- `searchKuwo(kw: string, limit: number): Promise<Track[]>`

## 3.3 详情 API
`src/modules/player/service.ts`
- `fetchMiguDetails(track: Track): Promise<Track>`
- `fetchNeteaseDetails(track: Track): Promise<Track>`
- `fetchQQDetails(track: Track): Promise<Track>`
- `fetchKuwoDetails(track: Track): Promise<Track>`
- `ensureTrackDetails(track: Track): Promise<Track>`

## 3.4 质量与歌词
`src/modules/player/quality.ts`
- `inferQualityFromUrl(url: string): { tag: string | null; label: string }`

`src/modules/player/lyrics.ts`
- `parseLRC(txt: string): Array<{ time: number; text: string }>`
- `findLyricIndex(lines, currentTime): number`

## 3.5 状态服务
`src/stores/search.ts`
- `searchAllSources(reset: boolean): Promise<void>`
- `requestMoreResults(): Promise<void>`
- `getInterleavedSearchList(): Track[]`

`src/stores/player.ts`
- `playTrack(track: Track, context?: PlayContext): Promise<void>`
- `playFromList(type, index, playlistId?): Promise<void>`
- `playNext(direction: 'prev' | 'next'): Promise<void>`
- `togglePlayPause(): void`

`src/stores/playlist.ts`
- `toggleFavorite(track: Track): void`
- `createPlaylist(name: string): void`
- `addTrackToPlaylist(playlistId: string, track: Track): void`

---

## 4. 里程碑（按天执行）

## D1：主数据流打通
目标：
- 能搜索
- 能看到列表
- 能点播放（可先不带歌词）

完成项：
1. 类型定义 + 3 个 store 初始化
2. 四平台搜索 API 实现
3. `searchAllSources(reset)` + 去重 + 交错排序
4. 左侧搜索面板 + 迷你列表渲染
5. 点击歌曲触发 `playTrack`（先只用已有 URL 或 mock）

验收：
- 搜索后可见结果
- 同歌曲不重复
- 自动首播生效

## D2：详情与播放稳定
目标：
- 详情补全
- 播放状态正确
- 进度与音量可用

完成项：
1. 四平台详情 API 实现
2. `ensureTrackDetails` 接入播放流程
3. `<audio>` 事件接入 store
4. 进度条点击跳转 + 音量滑杆 + 静音
5. 上一首/下一首 + 三种播放模式

验收：
- 播放、暂停、切歌稳定
- ended 行为与 mode 一致

## D3：歌词与列表完整
目标：
- 歌词体验恢复
- 右侧列表与收藏歌单完整

完成项：
1. `parseLRC` + 歌词高亮滚动
2. 右侧三 tab + `playContext` 联动
3. 收藏增删
4. 新建歌单 + 加入歌单 + 去重
5. 列表高亮当前播放项

验收：
- 三个 tab 切换后切歌逻辑正确
- 歌词高亮随时间移动

## D4：交互与动效收尾
目标：
- 交互行为与原版一致
- 视觉效果补齐

完成项：
1. 快捷键系统（含弹窗阻断）
2. 快捷键弹窗 + 新建歌单弹窗
3. Toast 通道统一
4. 粒子背景 + 涟漪效果
5. 中英文文案与语言持久化

验收：
- 关键快捷键全部可用
- 弹窗打开时仅 Esc 生效

---

## 5. 行为一致性红线
以下行为必须保持一致，否则视为回归：

1. 交错排序顺序固定：migu -> netease -> qq -> kuwo
2. 搜索结果首次自动首播
3. `results/favorites/playlist` 三上下文切歌
4. `list/single/shuffle` 三模式切歌
5. 两处触底加载更多
6. 弹窗打开时快捷键短路规则
7. 歌词无数据时显示空态，不报错

---

## 6. 建议提交粒度（Git）
建议每个里程碑 1~2 个提交，避免大杂烩：

1. `feat(search): add multi-source search and interleaved list`
2. `feat(player): add detail resolution and audio state flow`
3. `feat(playlist): add tabs favorites and custom playlists`
4. `feat(interaction): add shortcuts modals toast and effects`

---

## 7. 实施注意事项
1. 保留原有语义，不要提前“优化掉”原行为。
2. 对第三方 API 统一做容错，避免某源失败拖垮全局。
3. 先把链路跑通，再做样式精修。
4. 所有新文件统一 UTF-8 编码。
