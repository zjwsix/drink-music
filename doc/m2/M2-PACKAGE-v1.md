# M2-PACKAGE-v1

## 1. 目标与约束
- 目标：产出 Windows 下可直接分发的程序，优先“免安装（Portable）”形态。
- 约束：当前项目为 `Tauri 1 + React/Vite + Python sidecar`，且 `tauri.conf.json` 目前仅配置 `msi`。

## 2. 当前项目状态（与打包相关）
- 配置文件：`src-tauri/tauri.conf.json`
- 现状：
  - `distDir` 已指向 `../frontend/dist`
  - `bundle.externalBin` 已配置 `bin/musicdl_worker`（说明 sidecar 走外部二进制打包路径）
  - `targets` 当前为 `"msi"`（安装包，不满足“免安装”）

## 3. 打包方案（推荐）

### 方案A（推荐）：双产物发布
- 产物1：`MSI`（企业/普通用户标准安装）
- 产物2：`Portable ZIP`（免安装，解压即用）

优点：
- 覆盖最广，安装用户与免安装用户都能满足。
- 与现有 `msi` 配置兼容，风险最低。

### 方案B（仅免安装）：只发布 Portable ZIP
- 不生成 MSI，只保留便携包。
- 适合内部发版或对安装要求较低的场景。

风险：
- 用户环境差异（权限、杀软、路径）需自行兜底。

## 4. Portable 结构设计（落地标准）
- 建议发布包结构：
  - `drink-music-portable/`
  - `drink-music.exe`
  - `musicdl_worker-*.exe`（或打包后重命名为 `musicdl_worker.exe`，与运行时查找规则保持一致）
  - `README-PORTABLE.txt`（首次运行说明）
  - `LICENSE`（如需）

说明：
- Tauri 主程序可直接运行。
- Python sidecar 必须与主程序一起分发，否则搜索/下载能力不可用。

## 5. 配置调整建议（不执行，仅方案）

### 5.1 保留 MSI（现状）
- `targets: "msi"` 保留，作为安装版。

### 5.2 增加 Portable 产线
- 不依赖安装器，直接基于 Release 可执行文件和 sidecar 组包成 ZIP。
- 通过脚本统一收集以下文件：
  - `src-tauri/target/release/drink-music.exe`
  - sidecar 可执行文件（来自 `externalBin` 的编译产物）
  - 可选说明文档

### 5.3 sidecar 无控制台窗口（必须）
- 现象：若 sidecar 以默认控制台子进程方式启动，用户点击主程序后会出现额外 `cmd` 窗口。
- 规范：在 `src-tauri/src/services/sidecar.rs` 的 sidecar 启动命令中设置 Windows `CREATE_NO_WINDOW`。
- 最低要求：
  - 引入 `#[cfg(target_os = "windows")] use std::os::windows::process::CommandExt;`
  - 在 `Command` 构建完成后执行 `cmd.creation_flags(0x08000000);`
- 验收：Portable 包中双击 `drink-music.exe`，只出现 GUI，不出现额外黑窗。

## 6. 推荐实施流程（CI/CD 或本地均可）
1. 前端构建：`frontend/dist` 产物确认。
2. Tauri Release 构建：生成 `drink-music.exe`。
3. 校验 sidecar：确认 `musicdl_worker` 已进入发布目录。
4. 产物组包：
   - 安装版：保留 MSI。
   - 免安装版：整理为 `portable` 目录并压缩 ZIP。
5. 验收测试（必须）：
   - 干净 Windows 机器解压后可启动。
   - 搜索可用、下载可用、播放可用。
   - 默认下载目录权限正常。

## 7. 验收清单（Release Gate）
- [ ] 应用启动无报错。
- [ ] sidecar 拉起成功（搜索、下载链路可用）。
- [ ] 启动后无额外 `cmd`/控制台窗口弹出。
- [ ] 播放器可正常播放/暂停/切歌。
- [ ] 下载文件落地路径符合预期。
- [ ] 无需安装即可运行（Portable ZIP 验证通过）。
- [ ] Defender/杀软无高危误报（至少做一次抽检）。

## 8. 风险与规避
- WebView2 依赖风险：
  - Windows 10/11 大多内置；若缺失需提示安装 WebView2 Runtime。
- sidecar 路径风险：
  - 主程序与 sidecar 相对路径必须固定，建议发布脚本做路径校验。
- 证书与信任风险：
  - 未签名可运行，但可能出现“未知发布者”提示；正式发布建议代码签名。

## 9. 本项目建议结论
- M2 阶段建议采用“方案A 双产物发布”：
  - 对外：`MSI + Portable ZIP`
  - 对内测试：优先 `Portable ZIP`（反馈快、验证快）
- 在不改主业务代码前提下即可实施，主要工作集中在“发布脚本 + 验收流程”。
