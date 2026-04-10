# PACKAGE-v1

## 1. 目标
- 本地构建 Windows 免安装版（Portable ZIP），不生成安装器。

## 2. 实际执行环境
- OS: Windows
- Node: `v24.14.1`
- npm: `11.11.0`
- cargo: `1.91.0`
- tauri-cli: `1.6.6`

## 3. 实际执行步骤（已执行）

### Step 1: 前端依赖安装
命令：
```powershell
npm ci
```
结果：
- 首次执行报错 `spawn EPERM`（权限问题）。
- 提权后重试成功。

### Step 2: 前端构建
命令：
```powershell
npm run build
```
结果：
- 成功生成 `frontend/dist`。

### Step 3: Tauri Release 构建（免安装目标）
命令：
```powershell
cargo tauri build --bundles none
```
执行过程中的问题与修复：
1. 问题：`the package 'drink-music' does not contain this feature: custom-protocol`
   - 修复：在 `src-tauri/Cargo.toml` 增加：
   ```toml
   [features]
   default = ["custom-protocol"]
   custom-protocol = ["tauri/custom-protocol"]
   ```
2. 问题：`the bundle config must have a .ico icon`
   - 修复：在 `src-tauri/tauri.conf.json` 的 `tauri.bundle` 增加：
   ```json
   "icon": ["icons/icon.ico"]
   ```
3. 首次完整编译超时（依赖首次编译较慢），重跑后成功。

产物确认：
- `src-tauri/target/release/drink-music.exe`
- `src-tauri/target/release/musicdl_worker.exe`

### Step 4: Portable 目录组装与压缩
执行内容：
- 创建目录：`release/drink-music-portable-0.1.0/`
- 复制：
  - `drink-music.exe`
  - `musicdl_worker.exe`
- 生成说明文件：`README-PORTABLE.txt`
- 压缩输出：`release/drink-music-portable-0.1.0.zip`

## 4. 最终产物
- 目录：
  - `D:\tmp\music-1\drink-music\release\drink-music-portable-0.1.0\`
- ZIP：
  - `D:\tmp\music-1\drink-music\release\drink-music-portable-0.1.0.zip`
  - 大小：`52,261,367` bytes

## 5. 使用说明（给测试/发布）
1. 解压 `drink-music-portable-0.1.0.zip`
2. 保持 `drink-music.exe` 与 `musicdl_worker.exe` 在同一目录
3. 双击运行 `drink-music.exe`

## 6. 后续建议
- 后续版本建议将 `0.1.0` 改为读取 `src-tauri/tauri.conf.json` 的 `package.version` 自动命名。
- 建议沉淀一个 `scripts/package_portable.ps1`，实现一键构建与组包。

