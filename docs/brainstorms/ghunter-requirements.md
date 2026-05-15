---
date: 2026-05-15
topic: ghunter-v1
---

# GHunter v1 — Requirements

## Summary

GHunter v1 是一个 Tauri + Svelte 5 的轻量桌面应用，让开发者不用打开浏览器就能搜索 GitHub 项目、查看项目详情和 README、一键下载 release 资源，并支持收藏项目实现本地管理。极简工具风，内存占用低，纯本地工具。

---

## Problem Frame

开发者日常发现和获取开源项目需要反复在浏览器和桌面之间切换：打开 GitHub → 搜索 → 翻找合适的 repo → 找 releases 页 → 下载 → 记忆哪个项目有更新。这些步骤零散且重复，但没有一个足够轻量的桌面工具把这些串起来。现有的 GitHub CLI (`gh`) 是终端操作，不方便浏览 README 和图形化查看；GitHub Desktop 偏向代码协作而非发现和下载。GHunter 填补的是"发现→获取→管理"这个轻量场景。

---

## Actors

- A1. **开发者用户** — 搜索 GitHub 项目、查看详情、下载 release、收藏管理项目

---

## Key Flows

- F1. **搜索项目**
  - **Trigger:** 用户在搜索框输入关键词并回车
  - **Actors:** A1
  - **Steps:** 输入关键词 → 调用 GitHub Search API → 展示结果列表（名称、描述、stars、语言、owner） → 分页加载更多
  - **Outcome:** 用户看到匹配的 GitHub 项目列表，可点击进入详情
  - **Covered by:** R1, R2, R6

- F2. **浏览项目详情**
  - **Trigger:** 用户在搜索结果中点击一个项目
  - **Actors:** A1
  - **Steps:** 展示项目元数据（stars/forks/language/license/topics）→ 渲染 README → 切换查看 releases 列表
  - **Outcome:** 用户全面了解该项目并决定是否下载或收藏
  - **Covered by:** R3, R4, R5

- F3. **下载 release**
  - **Trigger:** 用户在项目详情的 releases 标签页点击一个 asset 的下载按钮
  - **Actors:** A1
  - **Steps:** 开始下载 → 显示下载进度 → 下载完成通知 → 文件保存到指定目录 → 记录下载历史（项目名、版本号、文件路径）
  - **Outcome:** Release 文件下载到本地，用户可打开所在目录，该版本标记为已下载
  - **Covered by:** R5, R6, R7

- F4. **收藏项目管理**
  - **Trigger:** 用户在项目详情页点击收藏按钮
  - **Actors:** A1
  - **Steps:** 收藏/取消收藏 → 本地 SQLite 持久化 → 收藏列表页查看 → 查看收藏项目有更新
  - **Outcome:** 用户可以管理和追踪感兴趣的项目（Phase 2 支持更新通知）
  - **Covered by:** R8, R9, R10

---

## Requirements

**[GitHub Search]**
- R1. 支持关键词搜索 GitHub 仓库，调用 GitHub Search API，展示仓库名称、描述、stars 数、编程语言、owner 头像
- R2. 支持分页/加载更多结果（每页 30 条）

**[Project Details & README]**
- R3. 项目详情展示完整元数据：stars、forks、open issues、编程语言、license、topics、最后更新时间
- R4. 项目 README 以 Markdown 渲染为 HTML 展示（支持代码高亮、图片、链接）

**[Releases & Downloads]**
- R5. 列出该项目所有 releases，显示版本号、发布日期、release 说明，以及每个 release 的 assets（可下载文件列表）
- R6. 点击 asset 即下载，显示下载进度条（百分比或速度），完成后系统通知
- R7. 记录每个已下载的 release 版本信息（项目名、版本号、下载时间、文件路径），本地持久化，在项目详情和收藏列表中标记已下载状态

**[Favorites & Local Storage]**
- R8. 用户可收藏/取消收藏任意 GitHub 项目
- R9. 收藏数据持久化到本地 SQLite，应用重启后保留
- R10. 独立"收藏"页面列出所有已收藏项目，可取消收藏

**[Settings & Configuration]**
- R11. 支持配置 GitHub Personal Access Token（可选），配置后提升 API 限额从 60次/h 到 5000次/h
- R12. 支持配置下载文件保存目录，默认系统下载文件夹

**[UI & UX]**
- R13. 默认暗色主题的极简界面
- R14. 搜索、加载、下载等操作有对应的加载状态（skeleton/进度指示器）
- R15. API 错误、网络错误、无结果等异常状态有清晰的提示信息

---

## Acceptance Examples

- AE1. **Covers R1, R2.** 用户在搜索框输入"ffmpeg"并回车，结果列表显示 30 个相关仓库，每个条目包含名称（如"FFmpeg/FFmpeg"）、描述、stars 数、语言（C）、owner 头像。滚动到底部自动加载下一页。
- AE2. **Covers R3, R4.** 用户点击某个搜索结果，详情页正确显示 1.2k stars、430 forks、C 语言、GPL license、"multimedia"等 topics，README 以格式化的 HTML 展示。
- AE3. **Covers R5, R6.** 用户在详情页切换到 releases 标签，显示版本列表（含日期）。点击某个 `.dmg` asset 的下载按钮，显示进度条，下载完成后在系统右上角弹出通知。
- AE4. **Covers R7, R9.** 用户在项目详情页点击收藏按钮（❤️）后按钮变为已收藏状态（❤️ filled）。切换到"收藏"页看到该项目在列表中，点击取消收藏后项目从列表移除。
- AE5. **Covers R10.** 未配置 token 时搜索功能正常运行。配置无效 token 后搜索失败时提示 token 无效。配置有效 token 后搜索正常。

---

## Success Criteria

- 用户从打开应用到完成第一次搜索并看到结果不超过 2 步（打开→输入→回车）
- 从搜索到开始下载一个 release 的最短路径不超过 3 次点击
- 应用启动后内存占用不超过 80MB
- 应用安装包大小不超过 10MB

---

## Scope Boundaries

- **GitLab / Gitee 等平台对接** — Phase 3，不在 MVP
- **GitHub Trending / 热门推荐** — Phase 2 或 3
- **Star 趋势图、项目对比** — 高级功能，不在 MVP
- **用户登录/账户系统** — 纯本地工具，不需要
- **移动端版本** — 桌面端先行
- **国际化/多语言** — MVP 暂不支持
- **自动更新应用自身** — 后续考虑
- **从收藏列表的更新通知** — Phase 2，MVP 只管理不通知

---

## Key Decisions

- **Tauri 2 + Svelte 5 + Tailwind CSS** — 最轻量组合，打包体积小，内存占用低
- **SQLite 本地存储** — 嵌入式数据库，无需独立进程，零额外内存开销
- **GitHub REST API** — 搜索功能基础，无需认证也可用（60次/h），配置 token 提升限额
- **分三期开发** — MVP 先做核心链路，不追求一次性做完所有功能

---

## Dependencies / Assumptions

- 用户需有网络连接才能搜索和下载（软件是联网工具）
- GitHub REST API 搜索端点在 MVP 范围内可用，无需 GraphQL
- 收藏数据存储在本地 SQLite 中，跨设备同步不在 MVP 范围内
- 下载使用 Tauri 内置的下载能力（`tauri-plugin-upload` 或其他 Tauri 下载方案）
- Markdown 渲染使用轻量库（如 `marked` 或 `svelte-markdown`）

---

## Outstanding Questions

### Resolve Before Planning

_无待解决问题。_

### Deferred to Planning

- [Affects R4] 具体使用哪个 Markdown 渲染库？需评估体积和功能
- [Affects R6] Tauri 下载方案的具体实现（`tauri-plugin-upload` vs Rust 侧 `reqwest` 下载）
- [Affects R8] SQLite 方案有哪些 Tauri 插件可选？需调研稳定性和维护状态
