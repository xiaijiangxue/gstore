---
title: feat: Add platform-smart release download for current OS
type: feat
status: active
date: 2026-05-16
origin: docs/brainstorms/ghunter-requirements.md
---

# feat: Add platform-smart release download for current OS

## Summary

在 releases 页面每个 release 顶部增加一个"智能识别当前系统"的一键下载按钮。Rust 侧新增 `get_platform` 命令返回当前操作系统（macOS / Windows / Linux），前端根据 asset 文件名关键词匹配合适的文件，把"从列表中找对应系统的文件下载"从手动操作变成自动完成。

---

## Requirements

- R1. 应用启动时自动检测当前操作系统（macOS/Windows/Linux）
- R2. 每个 release 顶部显示一个醒目的"Download for [OS]" 按钮，自动定位匹配的 asset
- R3. 匹配不到的 release 不显示智能下载按钮，回退到原有的逐 asset 下载列表
- R4. 智能下载按钮与逐 asset 下载按钮状态同步（下载中/已完成/出错）

**Origin flows:** F3 (下载 release)
**Origin actors:** A1 (开发者用户)
**Origin acceptance examples:** AE3 (Covers R5, R6)

---

## Scope Boundaries

- **不是"一键下载最佳版本"**：只针对当前 release 的 assets 匹配，不自动切换到最新 release
- **不是跨系统包管理**：不提供选择其他系统下载的能力，只匹配当前运行的系统
- **不是下载所有 asset**：只匹配一个最适合当前系统的 asset 进行智能推荐
- **不是文件类型安全校验**：仅通过文件名关键词匹配，不下载后校验

---

## Context & Research

### Relevant Code and Patterns

- `src-tauri/src/download.rs` — 已有 `download_asset` command，新的 `get_platform` command 放在同一目录下
- `src/lib/pages/ReleasesList.svelte` — UI 入口，已有逐 asset 下载按钮和状态管理逻辑
- `src/lib/downloads.ts` — 下载封装，下载流程与事件监听
- `src/lib/stores/downloads.ts` — 下载状态 Map
- `src/lib/github/types.ts` — `GitHubReleaseAsset` 类型定义（已有 `name`, `browser_download_url`）

### Institutional Learnings

- 无相关 learnings

### External References

- Tauri 2 command 模式参考 `download.rs` 中已有的 `#[tauri::command]` 模式

---

## Key Technical Decisions

- **平台检测用 Rust command 而非前端 `navigator.platform`**：`navigator.platform` 已废弃且在 Tauri webview 中可能不可靠。Rust 侧 `std::env::consts::OS` 是编译时确定的值，100% 可靠。新建 `get_platform` command 返回 "macos" / "windows" / "linux"。
- **文件名关键词匹配策略**：对 asset.name 做大小写不敏感的 substring 匹配。macOS 匹配 `.dmg`、`macos`、`darwin`、`.app`；Windows 匹配 `.exe`、`.msi`、`windows`、`win32`、`win64`；Linux 匹配 `.AppImage`、`.deb`、`.rpm`、`linux`、`ubuntu`、`amd64`。精确匹配优先级：exact extension 匹配 > 关键词包含。如果同 release 下多个 asset 匹配，优先选扩展名最具体的那一个（`.dmg` > `macos` 关键词）。

---

## Implementation Units

- U1. **Rust `get_platform` command + TypeScript wrapper**

**Goal:** 新增一个 Tauri command 返回当前 OS 标识，供前端调用

**Requirements:** R1

**Dependencies:** None

**Files:**
- Modify: `src-tauri/src/lib.rs`（register `get_platform` command）
- Create: `src-tauri/src/platform.rs`（get_platform command 实现）
- Create: `src/lib/platform.ts`（前端调用封装）

**Approach:**
1. 在 `platform.rs` 中实现 `get_platform` command：用 `std::env::consts::OS` 匹配返回 "macos" / "windows" / "linux"，其他统返回 "unknown"
2. 在 `lib.rs` 中 `mod platform` 并 `invoke_handler` 注册
3. `platform.ts` 导出 `getPlatform(): Promise<'macos' | 'windows' | 'linux'>`，内部调用 `invoke('get_platform')`

**Test scenarios:**
- Happy path: 在对应系统上 `invoke('get_platform')` 返回正确的 OS 字符串
- Edge case: 非主流系统（如 FreeBSD）返回 "linux" 作为 fallback

**Verification:**
- 调用 `getPlatform()` 返回当前系统标识（开发时手动验证）

---

- U2. **Asset platform matching utility**

**Goal:** 实现根据 OS 和 release assets 列表匹配合适 asset 的逻辑

**Requirements:** R2, R3

**Dependencies:** U1

**Files:**
- Create: `src/lib/releases.ts`（平台匹配函数 `findAssetForPlatform`）

**Approach:**
1. 定义匹配词表（大小写不敏感 substring 匹配）：
   - `macos`: ['.dmg', '.app', '.pkg'], ['macos', 'darwin', 'osx']
   - `windows`: ['.exe', '.msi'], ['windows', 'win32', 'win64', 'win']
   - `linux`: ['.appimage', '.deb', '.rpm'], ['linux', 'ubuntu', 'debian', 'amd64', 'x86_64']
2. 优先级：扩展名匹配 > 关键词匹配。匹配到多个 asset 时，优先选扩展名匹配的（`.dmg` > `macos` 关键词），若同为扩展名匹配或无关键词，选第一个
3. 无匹配时返回 `null`，上层不显示智能下载按钮
4. 导出函数 `findAssetForPlatform(assets: GitHubReleaseAsset[], platform: string): GitHubReleaseAsset | null`

**Patterns to follow:**
- `src/lib/github/types.ts` 中的类型定义

**Test scenarios:**
- Happy path: macOS 上 assets 包含 `foo.dmg` 和 `foo.zip`，返回 `foo.dmg`
- Happy path: Windows 上 assets 包含 `foo.exe` 和 `foo.msi`，返回 `foo.exe`（优先首个）
- Edge case: 同 release 只有 `.tar.gz` 和源码 zip，无任何匹配，返回 null
- Edge case: asset 名包含 `macos` 关键词但不含 `.dmg`（如 `macos-installer.sh`），仍匹配
- Edge case: 大小写不敏感 — `Foo.DMG` 应匹配 macOS

**Verification:**
- 单元测试或手动测试：对已知 asset 列表调用匹配函数，验证返回预期 asset 或 null

---

- U3. **UI integration in ReleasesList**

**Goal:** 在 release 卡片顶部添加醒目的"Download for [OS]" 智能下载按钮，与现有逐 asset 下载按钮状态同步

**Requirements:** R2, R3, R4

**Dependencies:** U2

**Files:**
- Modify: `src/lib/pages/ReleasesList.svelte`（集成智能下载按钮）

**Approach:**
1. 页面加载时调用一次 `getPlatform()` 获取当前 OS，缓存结果
2. 渲染每个 release 卡片时，用 `findAssetForPlatform` 检查是否有匹配 asset
3. 有匹配时，在 release 卡片顶部`#tag_name`下方添加一个醒目的蓝色按钮: "Download for macOS" / "Download for Windows" / "Download for Linux"
4. 按钮样式比逐 asset 按钮更突出（全宽或更宽、蓝底、带对应系统图标）
5. 按钮的状态绑定到 `downloadStates` 中该 asset 的状态（与逐 asset 按钮共享同一状态 key）
6. 无匹配时该 release 卡片保持现有样式（不显示智能按钮）
7. OS 图标建议用文字标签代替 SVG（" macOS"、"⊞ Windows"、"🐧 Linux"），保持简洁
8. 按钮位置：release tag 行下方、release body 前

**Patterns to follow:**
- 现有 `downloadAsset` 函数调用方式
- `downloadStates` 状态 Map 的键（`asset.browser_download_url`）保持一致

**Test scenarios:**
- Happy path: release 包含 `.dmg` asset，显示"Download for macOS"按钮，点击后下载该 `.dmg`
- Happy path: 下载中状态同步显示进度条，完成显示"Downloaded"
- Edge case: release 无匹配 asset，不显示智能按钮，逐 asset 列表正常展示
- Edge case: 智能按钮和逐 asset 按钮点同一个 asset，状态共享同步更新
- Error path: 平台检测失败（unknown），降级为不显示智能按钮

**Verification:**
- 打开一个包含 release 的项目详情页，验证智能按钮按当前系统正确显示
- 点击智能按钮下载，确认文件正确、进度条正常
- 找一个纯源码 release（无编译好的 asset），确认智能按钮不显示
