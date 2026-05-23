---
date: 2026-05-17
topic: multi-platform-support
---

# Multi-Platform Support (GitLab + Gitee)

## Summary

在现有纯 GitHub 功能的基础上，接入 GitLab (gitlab.com) 和 Gitee (gitee.com) 两个平台，让用户可以在 GHunter 中切换 source 进行搜索、浏览仓库详情、查看 Releases 和下载资源。搜索页支持 source 切换，收藏和更新收件箱跨 source 统一管理。

---

## Problem Frame

GHunter 目前只对接了 GitHub。对 zh-CN 用户来说，Gitee 是国内最大的代码托管平台；GitLab 则在企业/团队协作场景中被广泛使用。很多开发者同时在多个平台上有项目和 starred repos，需要在不同平台之间来回切换浏览器标签。

当前策略文档（STRATEGY.md）已规划了"多平台扩展"作为第四个工作轨道。GitHub 端的功能已经打磨到比较成熟的状态，此时接入新平台可以复用同一套UI框架和交互模式，边际成本相对较低。

> **产品提示（2026-05-17 review）：** 接入 GitLab/Gitee 使 GHunter 从"GitHub 桌面管家"转向"多平台代码浏览器"——名称"GHunter"暗示 GitHub-only，非 GitHub 平台体验（无星标导入、无 Trending）不如 GitHub 完整，平台选择器对所有用户可见。以上已在 Scope Boundaries 中标注。文档评审确认继续推进。

---

## Actors

- A1. **用户**: 使用 GHunter 桌面端搜索、浏览、收藏和下载来自不同平台的仓库

---

## Key Flows

- F1. **跨 Source 搜索**
  - **Trigger:** 用户在搜索页选择目标 source（GitHub / GitLab / Gitee），输入关键词
  - **Actors:** A1
  - **Steps:**
    1. 用户在搜索页顶部切换 source 选择器，选 GitHub / GitLab / Gitee
    2. 输入搜索关键词，回车触发搜索
    3. 结果卡片展示（source 标识 + 仓库元数据）
    4. 用户可点进仓库详情页
    5. 搜索超时/无结果/API 错误对应展示友好状态
  - **Outcome:** 用户在所选 source 中得到搜索结果，与选 source 前的体验一致
  - **Covered by:** R1, R2, R3, R4, R6

- F2. **跨 Source 仓库详情**
  - **Trigger:** 用户在搜索结果或收藏列表中点击一个仓库条目（来自任一 source）
  - **Actors:** A1
  - **Steps:**
    1. 加载仓库基本信息（描述、star 数、fork 数、语言、license、topics）
    2. 加载 README（GitLab 和 Gitee 用各自 API 获取）
    3. 加载 Releases 列表
    4. 在 README 和 Releases 两个 tab 间切换浏览
  - **Outcome:** 用户不必进入浏览器即可查看任意 source 的仓库详情和 releases
  - **Covered by:** R1, R2, R4, R6, R8

- F3. **跨 Source 收藏与下载**
  - **Trigger:** 用户收藏一个非 GitHub 仓库，或从收藏列表下载最新 release
  - **Actors:** A1
  - **Steps:**
    1. 在搜索结果详情页或收藏页面中切换收藏状态
    2. 数据存入 favorites 表（带 source 字段）
    3. 收藏列表中展示各 source 项目（视觉区分 source 来源）
    4. 用户点击"Download latest"时，调用对应 source adapter 获取 releases，匹配当前平台下载
    5. 更新收件箱记录对应 source 的 release 更新
  - **Outcome:** 收藏和下载不受 source 限制，统一管理
  - **Covered by:** R9, R10, R11, R12, R13

---

## Requirements

**[Source 抽象层]**
- R1. 定义统一的 SourceAdapter 接口（模块路径 `src/lib/adapters/`，接口文件 `src/lib/adapters/types.ts`），支持 search、getRepo、getReleases、getReadme、testConnection 方法；GitHub、GitLab、Gitee 各实现一个 adapter
- R2. 重构现有 GitHub 代码（client.ts、search.ts、repo.ts、releases.ts、readme.ts），通过 SourceAdapter 接口访问；同时更新所有前台组件（SearchPage、DetailPage、FavoritesPage、UpdatesPage、SearchResultCard、ReleasesList、TrendingPage、HistoryPage 等）为统一的 `Repo`/`Release`/`ReleaseAsset` 类型
- R3. 搜索页增加 source 切换控件（搜索框上方），可选值：GitHub / GitLab / Gitee；切换后搜索调用对应 adapter。切换时保留搜索文本、清空结果、重置过滤器，不自动触发搜索

**[GitLab 接入]**
- R4. 实现 GitLabAdapter：搜索（`GET /search?scope=projects`）、仓库详情（`GET /projects/{encoded_path}`）、Releases（`GET /projects/{encoded_path}/releases`）、README（`GET /projects/{encoded_path}/readme`、base64 解码）
- R5. 设置页增加 GitLab Token 配置项（API 用 `PRIVATE-TOKEN` header），可 Test Connection

**[Gitee 接入]**
- R6. 实现 GiteeAdapter：搜索（`GET /search/repositories`）、仓库详情（`GET /repos/{owner}/{repo}`）、Releases（`GET /repos/{owner}/{repo}/releases`）、README（`GET /repos/{owner}/{repo}/contents/README.md`、base64 解码，尝试多个常见路径）
- R7. 设置页增加 Gitee Token 配置项（API 用 access_token），可 Test Connection

**[统一错误处理]**
- R8. 各 SourceAdapter 统一错误类型（SourceError），含 source 标识、HTTP 状态、错误消息、是否触发了频率限制

**[收藏表跨 Source]**
- R9. favorites 表新增 `source TEXT NOT NULL DEFAULT 'github'` 列，UNIQUE 约束修改为 `(repo_id, source)`
- R10. favorites 相关 CRUD（addFavorite、removeFavorite、isFavorite）按 source 参数操作
- R11. view_history 表新增 `source TEXT NOT NULL DEFAULT 'github'` 列，UNIQUE 约束修改为 `(repo_id, source)`；相同 repo_id 的不同 source 项目不会覆盖彼此

**[Release Inbox 跨 Source]**
- R12. release_inbox 表新增 `source TEXT NOT NULL DEFAULT 'github'` 列，UNIQUE 约束修改为 `(repo_id, tag_name, source)`；release_reads 表同理
- R13. 更新收件箱检测（checkForUpdates 和 refreshInbox）遍历所有收藏项目，按 source 调用对应 adapter 获取 releases；`checked_releases` 状态 map 的 key 改为复合 key 避免跨 source 碰撞

**[下载跨 Source]**
- R14. 下载功能通过 Rust `download_asset` 命令实现；adapter 返回的资产 URL 和可选认证头（header 名 + 值）一起传给 Rust 端；Rust 端不做认证检查，直接使用提供的 header

**[Configuration 变更]**
- R15. `tauri.conf.json` 的 CSP 添加 `https://gitlab.com` 和 `https://gitee.com` 到 connect-src
- R16. `capabilities/default.json` 的 HTTP 插件 allow list 添加 `https://gitlab.com/**` 和 `https://gitee.com/**`

**[国际化]**
- R17. 所有新增 UI 文案（source 名称、Token 配置、连接测试消息、"View on GitLab/Gitee" 等）沿 i18n 政策，同时更新 en.ts 和 zh-CN.ts（不再有硬编码的 "View on GitHub"）

---

## Acceptance Examples

- AE1. **Covers R1, R2, R3.** 搜索页顶部出现三个 source 选择按钮（GitHub / GitLab / Gitee），默认选中 GitHub。切换后调用对应 adapter，结果卡片显示不同结果
- AE2. **Covers R9, R10.** GitHub 和 GitLab 上相同 ID 的仓库可以同时被收藏，互不覆盖
- AE3. **Covers R13.** 收藏一个 GitLab 项目后，checkForUpdates 会调用 GitLab adapter 获取 releases 并写入 inbox（带 source='gitlab'）
- AE4. **Covers R8.** GitLab API 返回 429 时抛出 SourceError，isRateLimit 为 true

---

## Success Criteria

- 用户可以在搜索页自由切换三个 source 并得到有效搜索结果
- 收藏列表展示来自不同 source 的项目，区分显示 source 来源
- 更新收件箱中的条目可追踪到来源 source
- 设置页可以为每个 source 单独配置 Token 并验证连通性
- 现有 GitHub 功能在重构后行为无退化

---

## Scope Boundaries

### Deferred for later

- **GitLab/Gitee 星标导入** — 仅 GitHub 支持星标导入（`/user/starred`），其他平台先不做
- **GitLab/Gitee 趋势** — 仅 GitHub Trending
- **自托管 GitLab 实例** — 仅对接 gitlab.com
- **GitLab/Gitee images/Issues/PR/MR** — README 图片重写和 Issues/PR/MR 管理暂不涉及

### Outside this product's identity

- **聚合搜索** — 每次只搜一个 source，不跨 source 合并结果
- **跨平台通知管理（对标 DevHub）** — GHunter 不做通知/Issues/PR 看板

---

## Key Decisions

- **使用 `source` 而非 `platform`** — 避免与现有 `src/lib/platform.ts`（OS 检测：macos/windows/linux）命名冲突。DB 列和 TypeScript 类型统一用 `source`
- **SourceAdapter 统一接口而非并行独立** — 代码最干净，未来加自托管 GitLab 或 Gitee 企业版时只需新增 adapter
- **搜索切换而非聚合** — 实现简单、API 天然隔离、结果展示无需适配多数据源合并
- **收藏表加 source 列而非拆表** — 保持单表查询和简单排序
- **下载的认证由 Rust 层传 auth header** — adapter 可提供认证头，经前端传递到 Rust `download_asset` 命令
- **统一返回类型（`Repo`/`Release`/`ReleaseAsset`/`Readme`）** — 各 adapter 将平台 API 结果映射到跨 source 类型，UI 组件无需条件渲染
- **Token 保持现有明文存储（settings.json）** — 设置页增加安全提示"Token 存储在本地配置文件中，请勿分享此文件"
- **ReadmeViewer 的 `html: true` 已改为 `html: false`** — 此安全修复在规划前已独立完成

---

## Dependencies / Assumptions

- GitLab API v4 和 Gitee API v5 的接口稳定，文档准确
- Gitee 请求频率限制与 GitHub 类似（未经验证），暂不做自适应降级，出现 429 时展示错误状态
- GitLab 和 Gitee 的 README 均通过单独 endpoint 返回 base64 编码内容，各 adapter 需处理 base64 解码
- GitLab project ID 需要将 `owner/repo` 做 URL 编码作为路径参数
- 当前 Tauri 的 `tauri-plugin-http` 在 CSP 和权限更新后可以正常请求 gitlab.com 和 gitee.com

---

## Outstanding Questions

### Resolve Before Planning

- [Affects R4][Needs research] GitLab 搜索结果数据结构的字段映射（full_name 需要 `namespace/project` vs GitHub 的 `owner/repo`）

### Deferred to Planning

- [Affects R1][Technical] `Repo`/`Release`/`ReleaseAsset`/`Readme` 统一类型的确切字段定义——规划阶段读取各平台 API 文档后确定
- [Affects R9, R12][Technical] SQLite migration 方案已确定——CREATE 新表 → INSERT INTO ... SELECT 'github' → DROP 旧表 → RENAME。在规划中给出 v5 migration 的完整 SQL
- [Affects R14][Technical] Rust `download_asset` 的 auth header 参数接口设计（可选 header 名 + 值的传参结构）
- [Affects R5][Technical] GitLab/Gitee `testConnection` 的具体 API endpoint（GitLab 为 `GET /user`，Gitee 待确认）
