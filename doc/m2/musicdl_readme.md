# musicdl 能力梳理（供 drink-music 上层接入）

本文基于本机已安装源码 `musicdl==2.10.2`（路径：`C:\tools\Python312\Lib\site-packages\musicdl`）整理，重点面向上层 GUI/sidecar 的可调用能力。

## 1. 核心定位

- `musicdl` 是 Python 音乐搜索/下载引擎。
- 上层推荐通过 `musicdl.musicdl.MusicClient` 统一调用，而不是直接调用各平台 client。
- 许可证：`PolyForm-Noncommercial-1.0.0`（非商用约束，发布前需法务确认）。

## 2. 主要可用能力

1. 多音源搜索（并发）
- API：`MusicClient.search(keyword)`
- 返回：按音源分组的歌曲列表（`dict[source, list[SongInfo]]`）

2. 批量下载
- API：`MusicClient.download(song_infos)`
- 支持 HTTP/HLS 下载流程
- 下载后可补充文件元信息、歌词、封面、标签写入（由内部 `SongInfoUtils` 执行）

3. 歌单解析
- API：`MusicClient.parseplaylist(playlist_url)`
- 部分音源实现，未实现的音源会抛 NotImplemented 或返回空

4. CLI 模式
- 命令入口：`musicdl`（交互式/参数式）
- 参数支持 `keyword`、`playlist-url`、`music-sources`、各类 JSON 配置项

## 3. 上层最关心的 Python API

## 3.1 MusicClient 初始化

```python
from musicdl import musicdl

client = musicdl.MusicClient(
    music_sources=["NeteaseMusicClient", "QQMusicClient"],
    init_music_clients_cfg={},   # 每个音源的初始化配置
    clients_threadings={},       # 每个音源线程数
    requests_overrides={},       # 每个音源请求参数覆盖（headers/proxies/timeout/cookies）
    search_rules={}              # 每个音源搜索规则
)
```

关键点：
- `music_sources` 可传空，内部会用默认音源集合。
- 每个 source 会创建独立 client；无效 source 会被忽略。

## 3.2 搜索

```python
results = client.search(keyword="打上花火")
```

返回结构（概念上）：

```python
{
  "NeteaseMusicClient": [SongInfo, SongInfo, ...],
  "QQMusicClient": [SongInfo, ...]
}
```

## 3.3 下载

```python
client.download(song_infos=[...])
```

输入 `song_infos` 为 `SongInfo` 列表（或可转换为同字段结构）。

## 3.4 歌单解析

```python
song_infos = client.parseplaylist("https://music.163.com/#/playlist?id=xxxx")
```

## 4. SongInfo 数据模型（对上层最有价值字段）

`musicdl.modules.utils.data.SongInfo` 主要字段：

- 来源信息：`source`、`root_source`
- 基础信息：`song_name`、`singers`、`album`、`duration`、`file_size`、`ext`
- 下载相关：`download_url`、`download_url_status`、`protocol`（`HTTP`/`HLS`）
- 文件落盘：`work_dir`、`save_path`
- 扩展信息：`lyric`、`cover_url`、`episodes`（有声内容）

说明：
- 上层展示列表至少需要：`song_name/singers/album/source/duration/file_size/download_url/ext/work_dir`。
- `download_url_status` 可辅助判断链接可下载性。

## 5. 支持音源（注册表）

`MusicClientBuilder.REGISTERED_MODULES` 中当前可见 40+ 个 source，常用包括：

- `NeteaseMusicClient`
- `QQMusicClient`
- `KuwoMusicClient`
- `MiguMusicClient`
- `KugouMusicClient`
- `QianqianMusicClient`
- 以及 YouTube/Apple/TIDAL/Deezer/SoundCloud 等

建议：
- GUI 默认启用“稳定国内源”子集，其他源放高级设置。

## 6. 可暴露给上层的推荐 API（面向 drink-music）

建议将 `musicdl` 能力收敛为这 4 个上层接口：

1. `health`
- 检查 `musicdl` 可导入、版本、运行环境信息

2. `search`
- 入参：`keyword`、`sources`、`timeout_sec`、`limit_per_source`、`work_dir`
- 出参：标准化 `items[]`（便于 UI 直接渲染）

3. `download`
- 入参：`task_id` + 选中 `item`
- 出参：JSONL 进度事件（started/progress/done/error）

4. `parse_playlist`（可选）
- 入参：`playlist_url`、`sources`
- 出参：标准化 `items[]`

## 7. 已识别的集成注意事项

1. 日志目录权限
- `musicdl` 和 sidecar 默认会写 AppData 日志。
- 受限环境可能出现 `PermissionError`，需要做日志路径回退策略。

2. 搜索时延与超时
- 多音源时请求可能较慢，建议上层超时设为 `60~120s`，并支持部分成功返回。

3. 输出污染
- 某些依赖会把日志输出到 stdout，sidecar 协议层需容忍并做 JSON 提取解析。

4. 编码与终端显示
- Windows 控制台可能出现中文乱码（日志显示），但不一定影响实际搜索结果。

## 8. 对当前项目的落地结论

- 你现在的架构（Tauri -> Rust -> sidecar -> musicdl）是可行的。
- 从能力上，`musicdl` 已覆盖你当前 M1 目标（搜索/下载/进度）。
- 后续建议优先做：
  1. source 分级（默认/高级）
  2. 搜索结果字段稳定化（版本兼容）
  3. 错误码与日志规范统一
