# drink-music

一款基于 Tauri + React + Python 的音乐播放器，支持多音源搜索、下载和在线播放。

## 技术栈

- **Frontend**: React 18 + Vite + TypeScript
- **Desktop**: Tauri 1.6 (Rust)
- **Sidecar**: Python + musicdl

## 功能特性

- 多音源音乐搜索
- 音乐下载
- 在线播放（边缓冲边播）
- 歌词同步展示
- 全局迷你播放器

## 项目结构

```
drink-music/
├── frontend/          # React 前端
├── sidecar/          # Python sidecar (musicdl)
├── src-tauri/        # Tauri Rust 后端
└── scripts/          # 构建脚本
```

## 开发

### 环境要求

- Node.js 18+
- Python 3.10+
- Rust 1.60+

### 运行

```bash
# 安装前端依赖
cd frontend && npm install

# 启动开发服务器
npm run dev
```

## 许可证

本项目基于 [PolyForm Noncommercial 1.0.0](./LICENSE) 许可证发布。

## 鸣谢

本项目使用了以下开源项目：

- **[musicdl](https://github.com/CharlesPikachu/musicdl)** - Python 音乐搜索/下载引擎，由 [CharlesPikachu](https://github.com/CharlesPikachu) 开发，提供多音源音乐搜索和下载能力。
