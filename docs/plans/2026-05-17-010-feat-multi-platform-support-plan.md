---
title: feat: Multi-platform support (GitLab + Gitee)
type: feat
status: active
date: 2026-05-17
origin: docs/brainstorms/ghunter-multi-platform-requirements.md
---

# Multi-Platform Support (GitLab + Gitee)

## Summary

通过 SourceAdapter 抽象层接入 GitLab (gitlab.com) 和 Gitee (gitee.com) 两个代码托管平台，重构现有 GitHub 代码为 GitHubAdapter，使搜索页支持 source 切换（每个 source 独立搜索），收藏/更新收件箱/view_history 跨 source 统一管理。所有 UI 组件使用统一 `Repo`/`Release`/`ReleaseAsset`/`Readme` 类型而非 `GitHubRepo`/`GitHubRelease`。

---

## Problem Frame

GHunter 目前只对接了 GitHub。对 zh-CN 用户来说 Gitee 是国内最大的代码托管平台，GitLab 在企业/团队场景广泛使用。策略文档（STRATEGY.md）已规划"多平台扩展"为 Track 4。现有代码需要重构以实现跨平台扩展。

---

## Requirements

源自 origin 文档的 R1-R17，本规划直接承载。

**Origin actors:** A1 (用户)
**Origin flows:** F1 (跨 source 搜索), F2 (跨 source 仓库详情), F3 (跨 source 收藏与下载)
**Origin acceptance examples:** AE1 (source 切换搜索), AE2 (相同 ID 跨 source 收藏), AE3 (跨 source 收件箱更新), AE4 (统一错误类型)

---

## Scope Boundaries

- **GitLab/Gitee 星标导入不做** — 仅 GitHub 支持
- **GitLab/Gitee 趋势不做** — 仅 GitHub Trending
- **自托管 GitLab 实例暂不支持**
- **聚合搜索不做** — 每次只搜一个 source
- **跨平台通知管理不做** — 对标 DevHub 的功能
- **README 图片重写仅限 GitHub**（GitHub adapter 的 getReadme 保留重写逻辑，其他 adapter 不做）
- **Token 保持现有 settings.json 明文存储**（设置页加安全提示）
- **`ReadmeViewer` 的 `html: true` 已在规划前修复为 `html: false`**

### Deferred to Follow-Up Work

- 下载记录的 `source` 列：`download_history` 表暂不加 source 列，当前 UNIQUE(repo_id, version, asset_name) 碰撞概率极低，后续有需要再加

---

## Context & Research

### Relevant Code and Patterns

| 模式 | 路径 |
|---|---|
| 现有 GitHub 模块 | `src/lib/github/` (7 files + types) |
| 数据库 CRUD 模式 | `src/lib/db/favorites.ts` 等 |
| 迁移模式 | `src-tauri/src/lib.rs` (v1-v4 migrations) |
| Rust 命令模式 | `src-tauri/src/download.rs`, 注册于 `lib.rs` |
| Tauri CSP/权限 | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json` |
| i18n 模式 | `src/lib/i18n/en.ts` + `zh-CN.ts` + `index.ts` |
| Store 模式 | `src/lib/stores/settings.ts`, `favorites.ts` |
| 页面组件模式 | `src/lib/pages/SearchPage.svelte` 等 |
| OS 平台检测 | `src/lib/platform.ts` + `src-tauri/src/platform.rs` |

### Consumer Files to Refactor (12 files)

| # | 文件 | 导入 |
|---|---|---|
| 1 | `src/lib/pages/SearchPage.svelte` | `GitHubRepo`, `searchRepositories`, `SearchFilters` |
| 2 | `src/lib/pages/SearchResultCard.svelte` | `GitHubRepo` |
| 3 | `src/lib/pages/DetailPage.svelte` | `GitHubRepo`, `GitHubRelease`, `getRepo`, `getReadme`, `getReleases` |
| 4 | `src/lib/pages/ReleasesList.svelte` | `GitHubRelease` |
| 5 | `src/lib/pages/FavoritesPage.svelte` | `GitHubRepo`, `getReleases`, `getStarredRepos` |
| 6 | `src/lib/pages/TrendingPage.svelte` | `GitHubRepo`, `searchRepositories` |
| 7 | `src/lib/pages/UpdatesPage.svelte` | `getReleases` |
| 8 | `src/lib/pages/HistoryPage.svelte` | `GitHubRepo` |
| 9 | `src/lib/pages/SettingsPage.svelte` | `checkTokenHealth` |
| 10 | `src/lib/updateChecker.ts` | `getReleases` |
| 11 | `src/lib/updateInbox.ts` | `getReleases` |
| 12 | `src/lib/releases.ts` | `GitHubReleaseAsset` |

---

## Key Technical Decisions

- **模块路径 `src/lib/adapters/`** — 避免与 `src/lib/platform.ts` (OS detection) 命名冲突
- **统一返回类型** — 定义 `Repo`/`Release`/`ReleaseAsset`/`Readme` 接口，各 adapter 映射平台 API 结果到此类型；UI 组件改为使用统一类型，无需条件渲染
- **保持 `src/lib/github/` 原有文件不动** — 新增 `GitHubAdapter` 类包装调用它们，不修改模块文件（不过 `types.ts` 中的类型可以逐渐迁徙到适配器统一类型）
- **Source 工厂函数** — `getAdapter(source: Source): SourceAdapter` 根据 source 字符串返回对应 adapter 实例
- **Rust 下载命令加可选 auth header** — `download_asset` 新增 `auth_header: Option<String>` 和 `auth_value: Option<String>` 参数
- **SQLite migration v5 用表重建** — SQLite 不支持 ALTER UNIQUE 约束，必须走 CREATE → INSERT INTO ... SELECT → DROP → RENAME 路径

---

## Open Questions

### Resolved During Planning

- **命名方案**: 使用 `source`（而非 `platform`/`host`/`provider`），避免与 OS 检测模块冲突
- **统一类型 vs 各 adapter 独立类型**: 统一 `Repo`/`Release`/`ReleaseAsset`/`Readme` 类型
- **下载认证**: Rust 端传可选 auth header
- **`testConnection` 加在 adapter 接口中**: 确认为 `testConnection(token: string): Promise<HealthResult>`
- **GitLab Mermaid endpoint**: `GET /users/{token}/projects` 用于获取路径编码后的 project id（如果需要）；正常情况下直接用 `GET /projects/{encoded_path}` 即可
- **CSP/permissions 需要更新**: 必做，不是假设
- **download_history 不加 source**: 实为 FYI，先不加

### Deferred to Implementation

- **GitLab full_name 字段映射**: 实现 GitLabAdapter 时确认返回的 `path_with_namespace` 是否与 GitHub `full_name` 格式兼容（都是 `owner/repo` 格式但 GitLab 多级 namespace 会是 `group/subgroup/project`）
- **Gitee README endpoint**: 实现 GiteeAdapter 时试验 `contents/README.md` 路径，失败时尝试 `contents/README.cn.md` 等
- **Gitee testConnection endpoint**: 实现时确认（大概率 `GET /users/{username}` 或 `GET /user`）
- **Rust `download_asset` 的 auth header 参数**: 用 `Option<String>` + `Option<String>` 还是 `Option<(String, String)>`，实现时决定

---

## Implementation Units

- U1. **[核心] 定义统一类型和 SourceAdapter 接口**

**Goal:** 创建 `src/lib/adapters/` 模块，定义跨 source 的统一类型 `Repo`/`Release`/`ReleaseAsset`/`Readme`/`SearchResults` 和 `SourceAdapter` 接口

**Requirements:** R1

**Dependencies:** None

**Files:**
- Create: `src/lib/adapters/types.ts` (统一类型 + SourceAdapter 接口)

**Approach:**
- `Source = "github" | "gitlab" | "gitee"` 联合类型
- 统一类型包含 UI 组件需要的所有字段（参考 `GitHubRepo`/`GitHubRelease`/`GitHubReleaseAsset`/`GitHubReadme` 中实际被组件使用的字段）
- `SourceAdapter` 接口方法：`search(query, page, filters)`, `getRepo(owner, repo)`, `getRelease(owner, repo, page)`, `getReadme(owner, repo)`, `testConnection(token)`
- `SourceError` 类：含 `source`, `status`, `message`, `isRateLimit`
- `getAdapter(source: Source): SourceAdapter` 工厂函数

**Patterns to follow:**
- 现有 `GitHubError` 结构 (`src/lib/github/client.ts` line 15-24)
- 工厂模式：简单 switch 语句，不做 DI 容器

**Test scenarios:**
- Happy path: 正确返回各 source 实例
- Edge case: 传入未支持的 source 字符串

**Verification:**
- TypeScript 编译通过，类型定义在 IDE 中可被正确推断

---

- U2. **[核心] 实现 SourceAdapter — GitHub 包装器和 GitLab/Gitee 适配器**

**Goal:** 实现三个 adapter。`GitHubAdapter` 包装现有 `src/lib/github/` 调用，`GitLabAdapter` 和 `GiteeAdapter` 各自对接平台 API。

**Requirements:** R1, R2 (partial), R4, R6, R8

**Dependencies:** U1

**Files:**
- Create: `src/lib/adapters/github.ts`
- Create: `src/lib/adapters/gitlab.ts`
- Create: `src/lib/adapters/gitee.ts`
- Create: `src/lib/adapters/index.ts` (工厂函数 registry)

**Approach:**
- `GitHubAdapter`：调用现有 `githubFetch`, `searchRepositories`, `getRepo`, `getReleases`, `getReadme`, `checkTokenHealth`，将返回的 `GitHubRepo`/`GitHubRelease` 映射为统一类型；`getReadme` 保留现有 URL 重写逻辑
- `GitLabAdapter`：用 `getToken("gitlabToken")` 获取 token，通过 `PRIVATE-TOKEN` header 请求 `gitlab.com/api/v4/`；搜索 `GET /search?scope=projects`，仓库 `GET /projects/{encodeURIComponent(path)}`，Releases `GET /projects/{path}/releases`，Readme `GET /projects/{path}/readme`（base64 解码），testConnection `GET /user`
- `GiteeAdapter`：用 `getToken("giteeToken")` 获取 token，通过 `?access_token=` query 参数请求 `gitee.com/api/v5/`；搜索 `GET /search/repositories`，仓库 `GET /repos/{owner}/{repo}`，Releases `GET /repos/{owner}/{repo}/releases`，Readme `GET /repos/{owner}/{repo}/contents/README.md`（base64 解码，尝试多个路径），testConnection `GET /user`
- 各 adapter 将平台特有的错误解析为统一的 `SourceError`，含 isRateLimit 判断
- 所有 token 通过 `src/lib/stores/settings.ts` 的 `getSetting("gitlabToken")` / `getSetting("giteeToken")` 读取

**Patterns to follow:**
- 现有 `githubFetch` 的 retry + rate limit 模式 (`src/lib/github/client.ts`)
- 现有 `getReadme` 的 base64 解码逻辑 (`src/lib/github/readme.ts` lines 13-18)

**Test scenarios:**
- Happy path: 各 adapter 搜索返回正确映射的统一类型结果
- Error path: 各 adapter 在 API 返回 429/403 时正确抛出 `SourceError` with `isRateLimit: true`
- Error path: 网络错误时抛出 `SourceError` without `isRateLimit`
- Edge case: GitLab 多级 namespace (group/subgroup/project) 路径编码正确
- Edge case: Gitee README 第一路径 404，自动尝试备选路径

**Verification:**
- 各 adapter 可独立实例化并返回统一类型数据
- `SourceError` 匹配 AE4（429 返回 isRateLimit: true）

---

- U3. **[配置] 更新 Tauri CSP 和 Capabilities**

**Goal:** 在 `tauri.conf.json` 和 `capabilities/default.json` 中添加新平台域，使 API 请求和下载不被 Tauri 拦截

**Requirements:** R15, R16

**Dependencies:** None（独立性高，可与其他单元并行）

**Files:**
- Modify: `src-tauri/tauri.conf.json`
- Modify: `src-tauri/capabilities/default.json`

**Approach:**
- CSP `connect-src` 添加 `https://gitlab.com` 和 `https://gitee.com`
- CSP `img-src` 添加 `https://gitlab.com` 和 `https://gitee.com`（以防 README 中有直接引用的图片）
- `capabilities/default.json` HTTP plugin allow 列表添加 `https://gitlab.com/**` 和 `https://gitee.com/**`
- 可选：添加 Gitee 的 raw 文件服务器 `https://gitee.com/**`（视 README 图片需要）

**Test scenarios:**
- Integration: 前端请求 `gitlab.com/api/v4/` 不被 CSP 拦截
- Integration: 前端请求 `gitee.com/api/v5/` 不被 CSP 拦截

**Verification:**
- Tauri 编译通过，dev server 中请求新平台 API 正常返回

---

- U4. **[数据库] Migration v5 添加 source 列**

**Goal:** 在 `favorites`/`view_history`/`release_inbox`/`release_reads` 四张表添加 `source TEXT NOT NULL DEFAULT 'github'` 列并更新 UNIQUE 约束

**Requirements:** R9, R10, R11, R12

**Dependencies:** None（独立性高，可与其他单元并行，但 UI 组件使用新列需要 U2+U7 完成）

**Files:**
- Modify: `src-tauri/src/lib.rs` (add migration v5)
- Modify: `src/lib/db/favorites.ts` (add source to Favorite/FavoriteInput, update queries)
- Modify: `src/lib/db/view_history.ts` (add source to ViewRecord/ViewRecordInput, update queries)
- Modify: `src/lib/db/release_inbox.ts` (add source to InboxEntry/InboxEntryInput, update queries)
- Modify: `src/lib/db/downloads.ts` (if adding source — see scope boundaries, deferred)

**Approach:**
- Migration v5 SQL（SQLite 必须重建表）:
  ```sql
  -- favorites
  CREATE TABLE favorites_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    owner TEXT NOT NULL,
    avatar_url TEXT,
    description TEXT,
    language TEXT,
    stars INTEGER DEFAULT 0,
    html_url TEXT,
    added_at TEXT NOT NULL DEFAULT (datetime('now')),
    source TEXT NOT NULL DEFAULT 'github',
    UNIQUE(repo_id, source)
  );
  INSERT INTO favorites_new SELECT *, 'github' FROM favorites;
  DROP TABLE favorites;
  ALTER TABLE favorites_new RENAME TO favorites;

  -- view_history
  CREATE TABLE view_history_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    owner TEXT NOT NULL,
    avatar_url TEXT,
    description TEXT,
    language TEXT,
    stars INTEGER DEFAULT 0,
    html_url TEXT,
    viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
    source TEXT NOT NULL DEFAULT 'github',
    UNIQUE(repo_id, source)
  );
  INSERT INTO view_history_new SELECT *, 'github' FROM view_history;
  DROP TABLE view_history;
  ALTER TABLE view_history_new RENAME TO view_history;

  -- release_inbox
  CREATE TABLE release_inbox_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    repo_full_name TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    release_name TEXT,
    body TEXT,
    html_url TEXT,
    published_at TEXT NOT NULL,
    fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
    source TEXT NOT NULL DEFAULT 'github',
    UNIQUE(repo_id, tag_name, source)
  );
  INSERT INTO release_inbox_new SELECT *, 'github' FROM release_inbox;
  DROP TABLE release_inbox;
  ALTER TABLE release_inbox_new RENAME TO release_inbox;

  -- release_reads
  CREATE TABLE release_reads_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    tag_name TEXT NOT NULL,
    read_at TEXT NOT NULL DEFAULT (datetime('now')),
    source TEXT NOT NULL DEFAULT 'github',
    UNIQUE(repo_id, tag_name, source)
  );
  INSERT INTO release_reads_new SELECT *, 'github' FROM release_reads;
  DROP TABLE release_reads;
  ALTER TABLE release_reads_new RENAME TO release_reads;
  ```

- `favorites.ts`: `Favorite`/`FavoriteInput` + source 字段，`addFavorite`/`removeFavorite`/`isFavorite` 加 source 参数
- `view_history.ts`: 同上，`addViewRecord` 加 source 参数
- `release_inbox.ts`: `InboxEntry`/`InboxEntryInput` + source 字段，`insertInboxEntry` 加 source 参数
- `removeInboxForRepo` 改为按 `(repo_id, source)` 删除
- `markAsRead`/`markAllAsRead`/`isEntryRead`/`getUnreadCount` 按 source 操作

**Patterns to follow:**
- 现有 migration v1-v4 的格式（`src-tauri/src/lib.rs`）
- 现有参数化查询模式（所有 SQL 用 `$1` 绑定）

**Test scenarios:**
- AE2: 相同 repo_id 的不同 source 仓库可被同时收藏，互不覆盖
- Integration: 已有数据迁移后 source 列默认值为 'github'
- Edge case: 新添加的 source 参数缺省时默认为 'github'
- Integration: `removeFavorite(repoId, source)` 只删除同时匹配 repo_id 和 source 的记录

**Verification:**
- app 重启后迁移自动生效
- 所有 CRUD 操作按 source 正确查询

---

- U5. **[store] 更新 favorites store 支持 source**

**Goal:** 更新 `stores/favorites.ts` 中的 `toggleFavorite`/`isFavorite` 逻辑支持 source 参数

**Requirements:** R10

**Dependencies:** U4 (db CRUD with source)

**Files:**
- Modify: `src/lib/stores/favorites.ts`

**Approach:**
- `toggleFavorite(repoId, input, source)` — source 默认为 `"github"`
- `loadFavorites()` 返回的 `Favorite[]` 已包含 source
- `notify()` 模式不变

**Test scenarios:**
- Happy path: 收藏一个 GitLab 仓库，列表中包含该条目且 source='gitlab'
- Edge case: 同一 repo_id 不同 source 的仓库可以同时收藏和取消收藏

**Verification:**
- store 的 subscribe 回调正确反映跨 source 状态变化

---

- U6. **[Ui] 重构搜索页支持 source 切换**

**Goal:** 搜索页顶部加 source 选择器，切换 source 后搜索调用对应 adapter

**Requirements:** R3, F1

**Dependencies:** U1, U2 (adapter), U5 (source-aware favorites)

**Files:**
- Modify: `src/lib/pages/SearchPage.svelte`
- Modify: `src/lib/pages/SearchResultCard.svelte`

**Approach:**
- 搜索框上方增加三个按钮式 source 选择器（GitHub / GitLab / Gitee），当前选中高亮
- `activeSource` 状态默认为 `"github"`，切换时清空结果、重置 page、保留搜索文本；不自动触发搜索
- `handleSearch` 改为使用 `getAdapter(activeSource).search(query, page, filters)`
- `searchRepositories` 中的 filter 构造改为 adapter 内自行处理（GitHub 拼 language 过滤、sort 参数；GitLab 和 Gitee 各自支持程度不同）
- `SearchResultCard` 的 `repo` prop 类型改为统一 `Repo` 而非 `GitHubRepo`
- 搜索过滤器的 language/sort 面板在非 GitHub source 下根据该平台 API 支持能力调整（GitLab 搜索不支持 language filter，Gitee 搜索有限支持）
- 搜索结果卡片添加 source 标识（小标签显示 GitHub/GitLab/Gitee）
- `toggleFavorite` 调用时传递当前 `activeSource`

**Patterns to follow:**
- 现有 `SearchPage.svelte` 的 debounce、suggestion、pagination 模式
- SearchResultCard 源码行 11: `repo: GitHubRepo` → `repo: Repo`

**Test scenarios:**
- AE1: 切换 source → 搜索 → 结果卡片显示不同 source 内容和标识
- Happy path: GitHub source 下搜索，filter 面板正常工作
- Happy path: 切换到 GitLab 再切回 GitHub，搜索文本保留，结果清空
- Edge case: 未配置某 source 的 token 时搜索，展示友好错误提示
- Error path: 某 source API 返回 429 时展示 rate limit 错误
- Edge case: 切换 source 时搜了一半，上次请求被取消（abort）

**Verification:**
- 三个 source 各自搜索返回正确结果
- 收藏操作跨 source 正确

---

- U7. **[Ui] 重构仓库详情页和 ReleasesList 为统一类型**

**Goal:** DetailPage、ReleasesList 使用统一 `Repo`/`Release`/`ReleaseAsset`/`Readme` 类型并调用对应 adapter

**Requirements:** R2, F2

**Dependencies:** U1, U2

**Files:**
- Modify: `src/lib/pages/DetailPage.svelte`
- Modify: `src/lib/pages/ReleasesList.svelte`

**Approach:**
- `DetailPage` prop `repo` 类型改为 `Repo`，不再为 `GitHubRepo`
- 调用 `getAdapter(repo.source).getRepo(...)` 获取完整数据
- 调用 `getAdapter(repo.source).getReadme(...)` 获取 README（GitHub adapter 含 URL 重写，GitLab/Gitee 不含）
- 调用 `getAdapter(repo.source).getReleases(...)` 获取 releases
- `ReleasesList` prop `releases` 类型改为 `Release[]`，`findAssetForPlatform` 调用不变（但需确认输入类型为 `ReleaseAsset[]`，由 U10 处理）
- 详情页底部链接 "View on GitHub" 改为动态 "View on {source}"，根据 `repo.source` 显示对应平台名称
- 收藏按钮调 `toggleFavorite` 传 `repo.source`

**Patterns to follow:**
- 现有 `DetailPage.svelte` 的 tab 切换模式
- 现有 `ReleasesList.svelte` 的 asset 匹配模式

**Test scenarios:**
- Happy path: GitHub 仓库详情正常显示（回归测试，行为无退化）
- Happy path: GitLab/Gitee 仓库详情正常显示（README + releases + 下载）
- Edge case: README 获取失败（4xx/5xx）显示友好提示而非崩溃
- Edge case: Releases 列表为空时展示正确空状态
- Integration: 详情页的收藏按钮正确使用 source 参数

**Verification:**
- 三个 source 的仓库详情页正常展示
- 行为与原有 GitHub 详情页一致（回归）

---

- U8. **[Ui] 重构收藏页支持跨 source**

**Goal:** FavoritesPage 展示所有 source 的收藏，下载最新 release 时调用对应 adapter

**Requirements:** R10, F3

**Dependencies:** U4, U5, U7

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- 收藏列表从 `getFavorites()` 获取（该函数返回已含 source 的数据）
- 列表项显示 source 标识（小标签区分 GitHub/GitLab/Gitee）
- `handleDownloadLatest` 改为使用 `getAdapter(fav.source).getReleases(...)`，不再硬编码 `../github/releases`
- `openDetail` 构造 `Repo` 时将 `html_url` fallback 改为 `null`（由 adapter 提供正确 url）
- `toggleFavorite` 调用传 `fav.source`

**Patterns to follow:**
- 现有 FavoritesPage.svelte 的列表渲染和下载模式

**Test scenarios:**
- Happy path: 收藏列表展示来自三个 source 的仓库
- AE2: GitHub 和 GitLab 上相同 repo_id 的仓库同时显示，互不覆盖
- Happy path: 从收藏页下载最新 release 时调用对应 adapter
- Error path: 某 source token 未配置，下载时显示友好错误

**Verification:**
- 收藏列表跨 source 正常展示
- 下载功能跨 source 正常

---

- U9. **[Ui] 重构更新收件箱和 updateChecker**

**Goal:** UpdatesPage 和 updateChecker/refreshInbox 按 source 调用对应 adapter

**Requirements:** R12, R13, F3

**Dependencies:** U4, U5, U2

**Files:**
- Modify: `src/lib/updateChecker.ts`
- Modify: `src/lib/updateInbox.ts`
- Modify: `src/lib/pages/UpdatesPage.svelte`

**Approach:**
- `updateChecker.ts`: 遍历 favorites 时读取 `fav.source`，调用 `getAdapter(fav.source).getReleases(...)`；`checked_releases` map 的 key 改为复合 key `"${source}:${repoId}"`
- `updateInbox.ts`: 同样按 `fav.source` 调用对应 adapter；`insertInboxEntry` 传入 source 参数
- `UpdatesPage.svelte`: `handleDownload` 改为读取 inbox entry 中的 source 字段，调用对应 adapter 的 getReleases；`removeUnfavorited` 的 key 需要改为复合 key
- `InboxEntry` 接口追加 source 字段后，前端读取无需额外处理

**Patterns to follow:**
- 现有 `updateChecker.ts` 的并发 worker 模式 (concurrency=3)
- 现有 `updateInbox.ts` 的 `refreshInbox` 模式

**Test scenarios:**
- AE3: 收藏一个 GitLab 项目后，checkForUpdates 调用 GitLab adapter 并写入 inbox（source='gitlab'）
- Happy path: GitHub 收藏的更新检测行为无退化
- Integration: checked_releases map 的复合 key 避免跨 source 碰撞

**Verification:**
- 更新收件箱跨 source 工作正常
- checked_releases 的向后兼容（已有记录只有 repo_id，缺少 source → 兼容处理）

---

- U10. **[refactor] 解耦 `releases.ts` 资产匹配函数**

**Goal:** `findAssetForPlatform` 从 `GitHubReleaseAsset[]` 改为接受统一 `ReleaseAsset[]` 类型

**Requirements:** R2 (partial)

**Dependencies:** U1

**Files:**
- Modify: `src/lib/releases.ts`
- (间接) 所有调用其的页面将在 U6-U9 中更新

**Approach:**
- 函数签名改为 `findAssetForPlatform(assets: ReleaseAsset[], platform: string): ReleaseAsset | null`
- 逻辑不变（extension 优先、keyword 回退）
- `ReleaseAsset` 必须包含 `name` 和 `browser_download_url` 字段

**Test scenarios:**
- Happy path: 给定 ReleaseAsset[] 和 platform，返回正确的资产或 null
- Edge case: assets 数组为空时返回 null
- Edge case: 无 extension 匹配时回退 keyword 匹配

**Verification:**
- 所有调用点编译通过
- 行为与原有逻辑一致

---

- U11. **[Ui] 重构趋势页、历史页和设置页**

**Goal:** TrendingPage、HistoryPage、SettingsPage 使用统一类型和 adapter

**Requirements:** R2 (partial), R5, R7

**Dependencies:** U1, U2, U7

**Files:**
- Modify: `src/lib/pages/TrendingPage.svelte`
- Modify: `src/lib/pages/HistoryPage.svelte`
- Modify: `src/lib/pages/SettingsPage.svelte`

**Approach:**
- `TrendingPage`: GitHub Trending 不受 source 影响，仍用 GitHub API。但需要改为通过 `getAdapter("github")` 调用（search 相关），或其他独立路径。趋势本身在 scope boundaries 中声明仅限 GitHub，无需 platform 泛化
- `HistoryPage`: view_record 数据已含 source，构造 `Repo` 对象时使用 `record.source`；`selectSuggestion` 调用 `addViewRecord` 传 source
- `SettingsPage`: 在现有 token 输入框下方增加 GitLab Token 和 Gitee Token 输入框；testConnection 按钮改为调用 `getAdapter("gitlab").testConnection(token)` 和 `getAdapter("gitee").testConnection(token)`
- 设置页 source token 的存储 key 为 `"gitlabToken"` 和 `"giteeToken"`（与 U2 中 adapter 的 getToken 一致）
- 设置页增加安全提示文字："Tokens are stored in local config file (settings.json). Do not share this file with others."

**Patterns to follow:**
- 现有 `SettingsPage.svelte` 的 token 配置 UI 模式
- 现有 `HistoryPage.svelte` 的 suggestion 模式

**Test scenarios:**
- Happy path: 可配置三个 source 的 Token 并调用 testConnection
- Happy path: 历史搜索建议按 source 显示（含 source 标识）
- Error path: testConnection 调 adapter 失败时显示对应 source 的错误消息

**Verification:**
- 设置页三个 token 都能独立配置和测试
- 历史页搜索建议携带 source 信息

---

- U12. **[Rust] 添加下载认证头支持**

**Goal:** Rust `download_asset` 命令支持可选 auth header，使 GitLab/Gitee 的 release asset 可通过认证下载

**Requirements:** R14

**Dependencies:** U2 (adapter 返回 auth header)

**Files:**
- Modify: `src-tauri/src/download.rs`
- Modify: `src/lib/downloads.ts`

**Approach:**
- Rust 端：`download_asset` 新增 `auth_header: Option<String>` 和 `auth_value: Option<String>` 参数
- 构造 `reqwest::Client::new()` 后，如果 auth_header 和 auth_value 都有值，调用 `.header(auth_header_name, auth_header_value)` 注入请求头
- TypeScript 端：`downloadAsset` 函数新增可选 `authHeader` 和 `authValue` 参数
- adapter 的 `getReleases` 返回的资产可以携带一个 `auth` 元数据（用于 Rust 下载时认证）

**Approach details on adapter auth integration:**
- `ReleaseAsset` 类型新增可选字段 `auth?`: `{ header: string; value: string }`
- `downloadAsset` 函数检查 asset.auth，如果有则传入 Rust 命令
- Rust 命令可选 auth 参数，无则按现有行为执行

**Patterns to follow:**
- 现有 `download_asset` 命令的参数模式
- `downloads.ts` 的 invoke 调用模式

**Test scenarios:**
- Happy path: 下载公开 release asset（无 auth）行为无退化
- Happy path: 下载需要认证的 asset 时正确注入 auth header
- Edge case: auth header 参数为 None/Option 时行为与未修改前一致

**Verification:**
- 现有下载流程完全不受影响（向后兼容）
- 需要认证的 asset 也能正确下载

---

- U13. **[i18n] 新增跨 source 国际化文案**

**Goal:** 所有新增 UI 文案更新 en.ts 和 zh-CN.ts，硬编码的 "GitHub" 引用改为动态

**Requirements:** R17

**Dependencies:** U6, U7, U8, U11（需要知道具体有哪些新文案）

**Files:**
- Modify: `src/lib/i18n/en.ts`
- Modify: `src/lib/i18n/zh-CN.ts`

**Approach:**
- 新增 namespace `source`:
  - `source.github` / `source.gitlab` / `source.gitee` (平台名称)
- 新增 settings keys:
  - `settings.gitlabTokenLabel` / `settings.giteeTokenLabel`
  - `settings.gitlabTokenPlaceholder` / `settings.giteeTokenPlaceholder`
  - `settings.tokenSecurityNote`
  - `settings.testingGitLabConnection` / `settings.testingGiteeConnection`
  - `settings.connectionSuccess`（已存在，复用）
  - `settings.connectionFailed`（已存在，复用）
- 修改 detail keys:
  - `detail.viewOnGitHub` → `detail.viewOn` with `{source}` 参数
- 修改 search keys:
  - `search.placeholder` → `search.placeholderGitHub`（保留现有）+ `search.placeholderGitLab` + `search.placeholderGitee`
- 修改 favorites keys（无变化，importStars 仅 GitHub，其他保持通用）
- 搜索 source 标签 + 空状态所需的文案

**Patterns to follow:**
- 现有 `en.ts` 和 `zh-CN.ts` 的键名格式和参数化方式
- CLAUDE.md 的 i18n 规则

**Verification:**
- 所有新文案在中英文下都有对应翻译
- 原 "View on GitHub" 在 GitHub 仓库详情中显示正常，非 GitHub 仓库显示对应平台名称

---

- U14. **[集成] App.svelte 和启动流程集成**

**Goal:** 确保 App.svelte 中的 tab 切换、checkForUpdates、getUnreadCount 等工作正常

**Requirements:** R12, R13 (integration)

**Dependencies:** U6, U7, U8, U9

**Files:**
- Modify: `src/App.svelte`

**Approach:**
- `checkForUpdates` 调用已在 U9 中更新，App.svelte 直接调用即可
- `getUnreadCount` 调用 U4 中已更新为按 source 计算（现有查询 JOIN release_reads 和 release_inbox，天然按复合 key 工作）
- 检查所有跨 source 场景的集成点，重点关注：
  - 从搜索结果点进详情（U6）
  - 从收藏列表点进详情（U8）
  - 从更新收件箱点下载（U9）
  - 从趋势页点进详情（U11）
  - 从历史页点进详情（U11）

**Test scenarios:**
- Integration: 完整的端到端流程：搜索 GitLab 仓库 → 收藏 → 查看详情 → 进入更新收件箱
- Edge case: 同时有 GitHub 和 GitLab 更新通知时，未读数正确计算

**Verification:**
- 所有 tab 切换和导航路径在跨 source 场景下正常工作
- 所有已声明的 scope boundaries 外功能不受到影响

---

## System-Wide Impact

- **交互图谱:** `App.svelte` → `updateChecker.ts` / `updateInbox.ts` / `ReleaseInbox.ts` 路径全部新增 source 感知
- **错误传播:** `SourceError` 替代 `GitHubError`，所有 catch 块需提前排查是否依赖 `GitHubError` 名字属性
- **状态生命周期风险:**
  - `checked_releases` 的 key 从 `repo_id` 变为 `source:repo_id` → 需要向后兼容（无 `:` 分隔符的 key 视作 source='github'）
  - `view_history` 的 `INSERT OR REPLACE` 不再因跨 source repo_id 碰撞而覆盖
- **API 接口面配套:**
  - `GitHubRepo`/`GitHubRelease`/`GitHubReleaseAsset`/`GitHubReadme`/`SearchResult` → 统一 `Repo`/`Release`/`ReleaseAsset`/`Readme`/`SearchResults`
  - `GitHubError` → `SourceError`
  - `githubFetch<T>` → adapter 内部使用，不暴露给调用方
  - `searchRepositories` → `getAdapter(s).search()`
  - `getReleases` → `getAdapter(s).getReleases()`
  - `findAssetForPlatform` 签名改为 `ReleaseAsset[]`（原本 `GitHubReleaseAsset[]`）
  - `downloadAsset` 签名新增可选 auth 参数
  - `download_asset` Rust 命令新增可选 auth 参数
- **不变的常量:**
  - `src/lib/platform.ts` 的 OS platform 类型不受影响（与 `source` 是两个独立概念）
  - App 启动时的 `checkForUpdates` 调用模式不变

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| 现有 GitHub 功能重构后出现回归 | 遵循"先 adapter 封装、后覆盖新平台、最后重构现有代码"的顺序；每个 UI 组件先在 GitHub source 下测试无退化再继续 |
| SQLite migration 出错导致数据丢失 | 迁移在 Rust 启动时执行，每个表都先创建新表再 insert-select-drop-rename，事务包裹；用户数据量小（本地桌面应用），风险可控 |
| 12 个 consumer 文件的修改量大，容易遗漏 | 按 U6→U7→U8→U9→U11 的组件顺序依次推进，App.svelte 做最终集成验证 |
| GitLab/Gitee API 与实际文档可能存在偏差 | 在 U2 中实现 adapter 时查阅对应 API 文档；GitLab 接口经过社区验证相对稳定；Gitee 的 endpoint 通过 `contents/README.md` 的 fallback 机制处理 |
| 部分 Gitee API 可能需要额外参数 | 保持 adapter 实现的灵活性，规划阶段不做精确接口绑定 |

---

## Sources & References

- **Origin document:** [docs/brainstorms/ghunter-multi-platform-requirements.md](../brainstorms/ghunter-multi-platform-requirements.md)
- **Repo research:** 12 consumer files identified across `src/lib/pages/`, `src/lib/github/`, `src/lib/`
- **Tauri CSP config:** `src-tauri/tauri.conf.json` line 23
- **Tauri capabilities:** `src-tauri/capabilities/default.json`
- **GitLab API v4 docs:** https://docs.gitlab.com/ee/api/
- **Gitee API v5 docs:** https://gitee.com/api/v5/
