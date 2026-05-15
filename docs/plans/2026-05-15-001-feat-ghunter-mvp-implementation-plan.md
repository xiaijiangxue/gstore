---
title: GHunter MVP Implementation
type: feat
status: active
date: 2026-05-15
origin: docs/brainstorms/ghunter-requirements.md
deepened: 2026-05-16
---

# GHunter MVP Implementation

## Summary

从零搭建 Tauri 2 + Svelte 5 桌面应用 GHunter，按 6 个实现单元顺序推进：项目脚手架初始化 → SQLite 数据层（收藏 + 下载记录）→ GitHub API 客户端模块（搜索、详情、releases）→ 前端页面（搜索、详情、收藏、设置）→ Rust 侧下载集成 → 最终打磨。每个单元独立可测，依赖顺序明确。

---

## Problem Frame

开发者日常发现和获取 GitHub 开源项目需要反复切换浏览器：打开 GitHub、搜索、翻页、找 releases 页、下载、记住版本。现有工具要么是终端操作（`gh` CLI）不方便看 README，要么偏向代码协作（GitHub Desktop）。GHunter 把"发现→获取→管理"整合到一个极简桌面工具中。目前项目目录仅有策略和需求文档，所有代码需从零搭建。

---

## Requirements

- R1. 支持关键词搜索 GitHub 仓库，展示名称、描述、stars、语言、owner 头像
- R2. 支持分页/加载更多（每页 30 条）
- R3. 项目详情展示完整元数据（stars、forks、issues、language、license、topics、最后更新）
- R4. README 以 Markdown 渲染为 HTML（支持代码高亮）
- R5. 列出 releases，显示版本号、日期、说明及 assets
- R6. 点击 asset 下载，显示进度条，完成后通知
- R7. 记录已下载的 release 信息（项目名、版本号、时间、文件路径）
- R8. 收藏/取消收藏项目
- R9. 数据持久化到本地 SQLite
- R10. 独立收藏页面
- R11. 支持配置 GitHub Token（可选）
- R12. 支持配置下载目录
- R13. 默认暗色主题极简界面
- R14. 加载状态指示器（skeleton/进度条）
- R15. API/网络/无结果等异常状态提示

**Origin actors:** A1 (开发者用户)
**Origin flows:** F1 (搜索项目), F2 (浏览项目详情), F3 (下载 release), F4 (收藏项目管理)
**Origin acceptance examples:** AE1 (Covers R1, R2), AE2 (Covers R3, R4), AE3 (Covers R5, R6), AE4 (Covers R7, R9), AE5 (Covers R10)

---

## Scope Boundaries

### Deferred for later

- **更新通知**（收藏项目的新 release 检测）— Phase 2
- **搜索历史 / 高级筛选** — Phase 2
- **下载取消**（中断进行中的下载并清理）— Phase 2
- **GitLab / Gitee 对接** — Phase 3
- **GitHub Trending** — Phase 2/3

### Outside this product's identity

- **用户登录 / 账户系统** — 纯本地工具
- **移动端版本** — 桌面端先行
- **国际化 / 多语言** — 暂不支持

### Deferred to Follow-Up Work

- **应用自动更新** — 单独 PR
- **自动化测试基础设施**（Vitest / Rust 单元测试）— MVP 先手动验证，后面再加测试框架

---

## Context & Research

### Technology Selections

| Concern | Choice | Rationale |
|---------|--------|-----------|
| 桌面框架 | Tauri 2 | 体积小（系统 webview），内存占用低 |
| 前端 | Svelte 5 + TypeScript | 无 runtime，编译型，打包最小 |
| 样式 | Tailwind CSS v3 | 极简工具风，优先稳定，减少模板升级风险 |
| 数据库 | `tauri-plugin-sql` (SQLite) | 官方插件，无独立进程，零额外内存 |
| Markdown | `markdown-it` + shiki | 通用性强，规避 Svelte 5 兼容风险，支持代码高亮 |
| 下载 | Rust `reqwest` + Tauri command + events | 进度控制清晰，适合 release asset 流式下载 |
| 脚手架 | `npm create tauri-app@latest --template svelte-ts` | 官方最新模板 |
| Token 存储 | `tauri-plugin-store` | 持久化到系统安全存储，避免 localStorage 丢失风险 |
| 文件夹选择 | `tauri-plugin-dialog` | 原生系统文件夹选择器 |
| 通知 | `tauri-plugin-notification` | 系统级下载完成通知 |

### Relevant Code and Patterns

- 无现有代码可参考，greenfield 项目
- UI 参考极简工具风格：DevToys、Homebrew、Raycast（仅参考交互风格）

### Institutional Learnings

- 无现有 learnings（docs/solutions/ 不存在）

### External References

- Tauri 2 文档：https://v2.tauri.app/
- `tauri-plugin-sql`：https://crates.io/crates/tauri-plugin-sql
- `tauri-plugin-dialog`：https://v2.tauri.app/plugin/dialog/
- `tauri-plugin-notification`：https://v2.tauri.app/plugin/notification/
- `tauri-plugin-store`：https://v2.tauri.app/plugin/store/
- `markdown-it`：https://github.com/markdown-it/markdown-it
- `shiki` WASM 配置：https://shiki.style/guide/install#bundling
- GitHub REST API 搜索端点：`GET /search/repositories`

---

## Key Technical Decisions

- **API 客户端纯 fetch，无额外 SDK**：GitHub REST API 只有几个端点（search, repos, releases），用原生 fetch + TypeScript 类型即可，无需 `octokit` SDK，减少依赖体积。需要在 CSP 中配置 `connect-src https://api.github.com`。
- **SQLite 双表结构**：`favorites` 表存收藏项目（repo_id, full_name, owner, description, language, stars, added_at），`download_history` 表存下载记录（id, repo_full_name, version, file_name, file_path, downloaded_at）。`download_history` 使用 `repo_id` 而非 `repo_full_name` 作为关联键，避免仓库重命名后数据孤立。
- **布局采用侧边导航**：左侧 Tab 栏（搜索、收藏、设置），右侧主内容区。搜索和详情在同一页面区域，点击结果右侧展开详情（非独立跳转）。Tab 切换时保持搜索状态不丢失。
- **导航历史栈**：详情面板携带 `sourceTab` 参数（'search' | 'favorites'），`Escape` 返回发起来源，而非固定回搜索列表。
- **Rust 侧 + JS 侧分工**：Rust 管理 SQLite（通过 `tauri-plugin-sql` JS 绑定）、文件下载（自定义 `reqwest` command + event）。JS 管理 UI、GitHub API 请求、`markdown-it` 渲染。
- **Markdown 渲染在前端完成**：获取 raw README 内容后在前端用 `markdown-it` 渲染，shiki 做代码高亮。限制 ~15 种常见语言语法包，控制冷启动体积。
- **CSP 必须在 U1 配置**：`tauri.conf.json` 的 `app.security.csp` 必须允许 `api.github.com`（connect-src）、`avatars.githubusercontent.com`（img-src）、`'unsafe-inline'`（Tailwind 内联样式）、`'wasm-unsafe-eval'`（shiki WASM）。
- **下载文件安全**：Rust command 只接收相对文件名，不做路径拼接；通过 `Path::file_name()` 丢弃目录前缀；下载到 `{filename}.ghunter.tmp` 临时文件，完成后原子重命名。

---

## Open Questions

### Resolved During Planning

- Markdown 渲染库？→ `markdown-it` + shiki
- 下载方案？→ Rust `reqwest` + Tauri command + events
- SQLite 方案？→ `tauri-plugin-sql`
- 项目框架？→ 官方脚手架 `svelte-ts` 模板
- Token 存储？→ `tauri-plugin-store`
- CSP 配置？→ 在 `tauri.conf.json` 中配置

### Deferred to Implementation

- GitHub API 调用的具体错误处理策略（重试 vs 直接报错？）— 在 U3 实现时决定。建议网络超时和 429/503 自动重试 2 次（指数退避）；其他 4xx 不重试。
- 分页是"滚动加载"还是"点击加载更多" — U4 实现时决定，优先"滚动加载"，底部增加加载指示器。
- 下载进度展示具体 UI 形式（进度条百分比 vs 环形进度）— U5 实现时决定，优先水平进度条。

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification.*

```mermaid
graph TD
    subgraph "Tauri WebView (Svelte 5 + TypeScript)"
        A["App.svelte (Layout + Tab Router)"]
        B["SearchPage.svelte"]
        C["DetailPage.svelte<br/>ReadmeViewer<br/>markdown-it + shiki"]
        D["FavoritesPage.svelte"]
        E["SettingsPage.svelte"]
        F["GitHub API Client<br/>(native fetch)"]
        G["Download Manager<br/>Progress State (store)"]
        H["SQLite Client<br/>(tauri-plugin-sql JS)"]
        N["Navigation Store<br/>sourceTab tracking"]

        A --> B & D & E
        B --> F
        C --> F
        C --> N
        F -->|"GET api.github.com"| I["GitHub REST API"]
        C --> J["ReadmeViewer"]
        J -->|"markdown-it"| J1["HTML Rendering"]
        J -->|"shiki (~15 langs)"| J2["Code Highlighting"]
        H -->|"query/execute"| M
    end

    subgraph "Tauri Rust Backend"
        K["lib.rs<br/>(Plugin Registry + Commands)"]
        L["download.rs<br/>(reqwest streaming)"]
        M["tauri-plugin-sql<br/>(SQLite)"]
        O["tauri-plugin-dialog"]
        P["tauri-plugin-notification"]
        Q["tauri-plugin-store<br/>(Token + Settings)"]

        K --> L & M & O & P & Q
    end

    subgraph "Storage"
        R["SQLite DB<br/>ghunter.db<br/>(favorites +<br/>download_history)"]
        S["File System<br/>~/.ghunter/downloads/<br/>(downloaded assets)"]
    end

    subgraph "Events"
        T["download:progress<br/>download:complete<br/>download:error"]
    end

    G -->|"invoke('download_asset')"| L
    L -->|"tauri::EventEmitter"| T
    T -->|"listen"| G
    L -->|"reqwest::stream"| S
    D -->|"read"| H
    E -->|"dialog:open()"| O
    L -->|"notification:send()"| P

    style I fill:#f96,stroke:#333
    style R fill:#9cf,stroke:#333
    style S fill:#9cf,stroke:#333
```

**前端与 Rust 的通信路径：**
- GitHub API → 前端直接 fetch（不经过 Rust），需要 CSP `connect-src` 白名单
- SQLite → 前端通过 `@tauri-apps/plugin-sql` JS 绑定（Rust 只注册插件和 migration）
- 下载 → 前端 `invoke('download_asset', {...})` → Rust `reqwest` 流式下载 → 事件推送到前端
- Token/设置 → 前端通过 `@tauri-apps/plugin-store` 读写
- 文件夹选择 → 前端调用 `dialog.open()`（Tauri plugin）

---

## Implementation Units

- U1. **Project Scaffolding & Dependency Setup**

**Goal:** 初始化 Tauri 2 + Svelte 5 + TypeScript 项目，配置 CSP，安装所有必要依赖，验证 Svelte 版本，确保 `npm run tauri dev` 能跑起来

**Requirements:** R13

**Dependencies:** None

**Files:**
- 脚手架自动生成（参考，非手动创建）：`package.json`, `vite.config.ts`, `tsconfig.json`, `svelte.config.js`, `index.html`, `src/main.ts`, `src/app.css`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `src-tauri/capabilities/default.json`
- 手动创建/修改：
  - Modify: `src-tauri/tauri.conf.json`（配置 CSP: `app.security.csp`）
  - Modify: `src-tauri/capabilities/default.json`（添加插件权限）
  - Create: `src-tauri/capabilities/csp.json`（可选，CSP 文档参考）

**Approach:**
1. 使用 `npm create tauri-app@latest . -- --template svelte-ts` 初始化项目（`.` 表示在当前目录创建，如果交互式不允许则重新创建目录后移入）
2. **验证 Svelte 版本**：读取 `package.json` 确认 `svelte` 版本 >= 5。如果是 Svelte 4，运行 `npm install svelte@5` 并检查需不需要 `npx svelte-migrate@latest runes` 迁移
3. 安装额外依赖：
   - Tailwind CSS v3, postcss, autoprefixer
   - `tauri-plugin-sql`（`cargo add tauri-plugin-sql --features sqlite` + `npm run tauri add sql`）
   - `tauri-plugin-dialog`（`npm run tauri add dialog`）
   - `tauri-plugin-notification`（`npm run tauri add notification`）
   - `tauri-plugin-store`（`npm run tauri add store`）
   - `markdown-it`, `@types/markdown-it`
   - `shiki`, `@shikijs/core`, `@shikijs/langs/prebundled`
4. **配置 CSP**：在 `tauri.conf.json` 中添加 `app.security.csp`：
   ```
   default-src 'self'; 
   connect-src 'self' https://api.github.com; 
   img-src 'self' https://avatars.githubusercontent.com https://raw.githubusercontent.com https://*.githubusercontent.com asset: data:; 
   style-src 'self' 'unsafe-inline'; 
   script-src 'self' 'wasm-unsafe-eval'
   ```
5. 在 `lib.rs` 中注册所有插件
6. 确认 `npm run tauri dev` 能正常启动

**Test scenarios:**
- `npm run tauri dev` 启动后 Tauri 窗口正常打开
- 控制台无 CSP 报错，发起 fetch 到 `https://api.github.com` 正常返回
- `package.json` 中 svelte 版本 >= 5

**Verification:**
- 开发服务器启动成功，Tauri 窗口显示 GHunter 标题
- 在 Tauri 窗口（不是浏览器）中测试 fetch 到 GitHub API 确认 CSP 生效

---

- U2. **SQLite Data Layer (Favorites + Download History)**

**Goal:** 建立本地 SQLite 数据库，包含 favorites 和 download_history 两张表，封装 CRUD 操作供前端调用

**Requirements:** R7, R8, R9, R10

**Dependencies:** U1

**Files:**
- Modify: `src-tauri/src/lib.rs`（注册 plugin + migrations）
- Create: `src/lib/db.ts`（数据库初始化 + singleton 连接管理）
- Create: `src/lib/db/favorites.ts`（收藏 CRUD）
- Create: `src/lib/db/downloads.ts`（下载记录 CRUD）

**Approach:**
1. **数据库连接策略**：`getDb()` 懒加载 singleton 模式，只在首次调用时 `Database.load('sqlite:ghunter.db')`。数据库文件位于 `$APPDATA/ghunter/ghunter.db`。只在应用启动后调用（Tauri plugin 注册完成后），不做顶层 import-time 加载。
2. **Migration 策略**：在 `lib.rs` 使用 `tauri_plugin_sql::Builder` 的 `add_migrations` 注入建表 SQL。migrations 是**追加式**的：不允许修改已有 migration，新字段加新的 migration version。
3. `favorites` 表：`id (INTEGER PK), repo_id (INTEGER UNIQUE), full_name (TEXT), owner (TEXT), avatar_url (TEXT), description (TEXT), language (TEXT), stars (INTEGER), html_url (TEXT), added_at (TEXT)`
4. `download_history` 表：`id (INTEGER PK), repo_id (INTEGER), repo_full_name (TEXT), version (TEXT), asset_name (TEXT), file_path (TEXT), downloaded_at (TEXT), UNIQUE(repo_id, version, asset_name)` — 使用 `repo_id` 关联，避免仓库重命名后数据孤立
5. 封装 TypeScript 类型和异步 CRUD 函数：`addFavorite`, `removeFavorite`, `getFavorites`, `isFavorite`, `addDownloadRecord`, `getDownloadHistory`, `isDownloaded`
6. 除收藏列表外也支持按收藏查看项目详情。所有 CRUD 请求使用参数化绑定（`$1`, `$2`），不拼接 SQL 字符串

**Patterns to follow:**
- 参考 `tauri-plugin-sql` 官方示例

**Test scenarios:**
- 添加收藏后，`getFavorites()` 返回包含该项目
- 重复添加同一项目不报错（UNIQUE 约束处理）
- 取消收藏后，`getFavorites()` 不再包含该项目
- 添加下载记录后，`getDownloadHistory()` 包含该记录
- 应用重启后数据保留
- Edge case: SQLite 写入失败（磁盘满）时，CRUD 函数抛出可捕获的错误而非静默失败

**Verification:**
- 在浏览器 DevTools 中调用 `getFavorites()` 等函数返回正确结果

---

- U3. **GitHub API Client Module**

**Goal:** 封装 GitHub REST API 请求逻辑，提供搜索仓库、获取详情、获取 README、获取 releases 的功能，支持 Token 配置

**Requirements:** R1, R2, R3, R4, R5, R11

**Dependencies:** U1

**Files:**
- Create: `src/lib/github/client.ts`（基础 fetch 封装，Token 注入，重试逻辑）
- Create: `src/lib/github/types.ts`（TypeScript 接口定义）
- Create: `src/lib/github/search.ts`（搜索 API）
- Create: `src/lib/github/repo.ts`（仓库详情 API）
- Create: `src/lib/github/releases.ts`（Releases API）
- Create: `src/lib/github/readme.ts`（README 获取）

**Approach:**
1. 基础客户端：封装 `fetch()`，自动从 `tauri-plugin-store` 读取 Token 注入 header，错误处理（API 限制、网络错误、404），类型化响应
2. 搜索端点：`GET /search/repositories?q={query}&page={n}&per_page=30`，返回列表 + 总数
3. 仓库详情：`GET /repos/{owner}/{repo}`，返回完整元数据
4. Releases：`GET /repos/{owner}/{repo}/releases?page={n}&per_page=10`，返回 releases + assets
5. README：`GET /repos/{owner}/{repo}/readme`，返回 base64 编码内容，解码后传给前端；同时重写 README 里的相对图片和链接（`raw.githubusercontent.com` / `github.com`），确保在详情页中可访问
6. Token 通过设置页面保存到 `tauri-plugin-store`，客户端每次请求自动读取
7. 速率限制处理：响应 header 解析 `X-RateLimit-Remaining`，剩余小于 10 时显示低量警告；剩余 0 时提示配置 Token。同时处理 `X-RateLimit-Reset` 和二次速率限制的 `Retry-After` header
8. 重试策略：网络超时和 HTTP 429/503 自动重试最多 2 次（指数退避 1s → 2s）；4xx 非 429 错误不重试

**Patterns to follow:**
- 单一职责：每个端点一个模块
- 错误类型区分：API 限制错误、网络错误、仓库不存在、无搜索结果

**Test scenarios:**
- Happy path: 搜索"ffmpeg"返回结果列表（至少包含 FFmpeg/FFmpeg）
- Happy path: 获取特定仓库详情返回完整字段（stars, language, topics 等）
- Happy path: 获取 releases 返回版本列表（含 assets）
- Error path: 搜索空字符串返回空结果而非报错
- Error path: 不存在的仓库返回友好错误提示
- Error path: API 限制达到时提示用户配置 Token
- Error path: 网络断开时显示"网络连接失败"而非白屏

**Verification:**
- 在页面 DevTools 中调用 API 函数并验证返回数据结构

---

- U4. **Core Pages (Search, Detail, Favorites, Settings)**

**Goal:** 搭建完整 UI：左侧 Tab 导航，搜索页、详情面板、收藏页、设置页，GitHub API 和 SQLite 数据正确展示

**内部 waypoints（按依赖顺序）：**
1. U4.1 **Shell** — `App.svelte` 布局 + `Sidebar.svelte`（三 Tab 切换骨架）
2. U4.2 **搜索流** — `SearchPage.svelte` + `SearchResultCard.svelte` + 加载/错误/空状态组件
3. U4.3 **详情流**（U5 的门槛）— `DetailPage.svelte` + `ReadmeViewer.svelte` + `ReleasesList.svelte`（初始只展示，下载按钮在 U5 接入）+ `FavoriteButton.svelte`
4. U4.4 **辅助页面** — `FavoritesPage.svelte` + `SettingsPage.svelte`（不在 U5 关键路径上）

**Requirements:** R1, R2, R3, R4, R5, R8, R10, R11, R12, R13, R14, R15

**Dependencies:** U2, U3（U4.4 仅需 U2）

**Files:**
- Modify: `src/App.svelte`（整体布局：左侧 Tab + 右侧内容区，U1 模板文件改为 Modify）
- Create: `src/lib/stores/settings.ts`（设置状态，使用 `tauri-plugin-store`）
- Create: `src/lib/stores/favorites.ts`（收藏状态）
- Create: `src/lib/stores/navigation.ts`（导航历史栈：`sourceTab` 跟踪）
- Create: `src/lib/stores/theme.ts`（暗色/亮色主题状态，在 U1 创建以便后续页面从开始就支持暗色）
- Create: `src/lib/components/Sidebar.svelte`（左侧导航栏）
- Create: `src/lib/pages/SearchPage.svelte`（搜索页面）
- Create: `src/lib/pages/DetailPage.svelte`（项目详情面板）
- Create: `src/lib/pages/FavoritesPage.svelte`（收藏页面）
- Create: `src/lib/pages/SettingsPage.svelte`（设置页面）
- Create: `src/lib/components/SearchResultCard.svelte`（搜索结果卡片，内含小小❤️收藏按钮）
- Create: `src/lib/components/ReadmeViewer.svelte`（README 渲染组件）
- Create: `src/lib/components/ReleasesList.svelte`（Releases 列表组件，初始只展示不含下载交互）
- Create: `src/lib/components/FavoriteButton.svelte`（收藏按钮）
- Create: `src/lib/components/LoadingSkeleton.svelte`（加载骨架屏）
- Create: `src/lib/components/ErrorState.svelte`（错误状态展示）
- Create: `src/lib/components/EmptyState.svelte`（空状态）

**Approach:**
1. **布局**：左侧固定宽度 Sidebar（SVG 图标代替 emoji 以支持无障碍），右侧主内容区。三个 Tab：搜索、收藏、设置。Tab 切换保持搜索状态不丢失（导航 store 缓存搜索结果）。详情面板不是独立页面而是主内容区的子视图。
2. **导航历史栈**：`navigation.ts` store 维护 `{source: 'search' | 'favorites'}` 栈。进入详情时 push 来源，Escape 时 pop。Tab 切换时 `sourceTab` 决定返回目标，而非硬编码为搜索。
3. **搜索页**：顶部搜索输入框 + enter 搜索，下方结果卡片列表（头像、名称、描述、语言色球、stars、license、❤️收藏按钮）。滚动到底部自动加载更多，底部显示"加载更多..."指示器。搜索结果使用 $state 而非 $derived 以便 Tab 切换后恢复。
4. **详情面板**：点击结果切换为详情视图。顶部：项目基本信息（标题、stars/forks/issues 统计、语言、license、topics 标签）。下方两个子 Tab："README" 和 "Releases"
5. **README 视图**：使用 `markdown-it` 渲染。shiki 用 `@shikijs/langs/prebundled` 只加载 ~15 种常见语言（js, ts, python, rust, go, java, c, cpp, ruby, php, shell, yaml, json, markdown, html），加载时 `import()` 而非同步引入，减少冷启动时间。相对资源重写：`./path` → `https://raw.githubusercontent.com/{owner}/{repo}/{branch}/path`。
6. **Releases 视图**：列表展示版本号、日期、说明摘要。每条对应 assets 列表，每个 asset 有下载按钮（U5 接入实际下载功能）。下载过的 release 标记"已下载"。
7. **搜索结果卡片**：直接在卡片上显示 ❤️ 收藏按钮，不需进入详情即可收藏/取消收藏。点击后立即更新 store。
8. **收藏页**：列表形式展示所有收藏项目（同搜索结果卡片风格），点击进入详情（会带上 `sourceTab: 'favorites'`），支持取消收藏。
9. **设置页**：Token 输入框（密码模式）、下载目录路径选择（通过 `@tauri-apps/plugin-dialog` 打开原生文件夹选择器）。Token 和下载目录都通过 `tauri-plugin-store` 持久化。输入变化后自动保存，保存后显示"已保存"提示。
10. **加载状态**：搜索时骨架屏（3-5 个占位卡片），详情加载时骨架屏。分页加载时只显示"加载更多..."小指示器（非完整骨架屏）。
11. **错误状态**：API 限制 → "API rate limit exceeded，请配置 GitHub Token"；网络错误 → "网络连接失败，请检查网络"；无结果 → "未找到相关项目"
12. **空状态**：收藏为空 → "还没有收藏任何项目"；搜索框初始状态 → "输入关键词搜索 GitHub 项目"
13. **暗色主题**：使用 `tauri-plugin-store` 持久化用户选择，默认跟随系统 `prefers-color-scheme`，可手动切换。在 U1 就配置好主题 store，U4 开始所有 UI 在暗色/亮色双模式下开发。

**Patterns to follow:**
- Svelte 5 runes 模式：`$state`, `$derived`, `$effect`
- 组件 props 使用 `interface` 类型定义
- README 中的相对图片和链接需要重写为 GitHub raw / html URL

**Test scenarios:**
- Sidebar Tab 切换正确显示对应页面，搜索状态不丢失
- 搜索输入框支持 enter 触发搜索，搜索中显示骨架屏
- 搜索结果显示卡片（名称、描述、stars、语言色球），卡片上❤️可直接收藏
- 滚动到底部触发下一页加载，底部显示加载指示器
- 点击结果切换详情视图，详情包含来源追踪
- 从收藏页进入详情后按 Escape 回到收藏页（非搜索）
- 收藏按钮点击后状态切换（空心 ↔ 实心），数据持久化
- 收藏页面展示所有收藏，取消收藏后列表更新
- Token 输入保存后，API 请求 header 正确携带
- 设置下载目录后保存，路径正确显示
- 无结果/网络错误/API 限制三种状态分别显示对应文案
- 暗色模式和亮色模式均可正常切换，无样式断裂

**Verification:**
- 端到端：搜索 → 查看详情 → 直接在卡片上收藏 → 切换到收藏页看到项目 → 进入详情 → Escape 回收藏页 → 取消收藏

---

- U5. **Download Integration with Progress Tracking**

**Goal:** 对接 Rust `reqwest` 下载实现，展示实时进度，下载完成后记录到 SQLite 并通知，确保文件安全

**Requirements:** R5, R6, R7, R12

**Dependencies:** U2（`downloads.ts`）, U3（`types.ts`）, U4（`ReleasesList.svelte` + stores 模式，不必等 U4 全部完成）

**Files:**
- Modify: `src-tauri/Cargo.toml`（add `reqwest`, `tokio`）
- Modify: `src-tauri/src/lib.rs`（register command）
- Create: `src-tauri/src/download.rs`（Rust 侧流式下载实现，含路径安全 + 临时文件管理）
- Create: `src/lib/downloads.ts`（下载封装 + 进度管理）
- Modify: `src/lib/components/ReleasesList.svelte`（集成下载按钮 + 进度）
- Create: `src/lib/components/DownloadProgress.svelte`（下载进度组件：水平进度条）
- Create: `src/lib/stores/downloads.ts`（下载状态管理，Map<assetUrl, DownloadState>）

**Approach:**
1. **Rust command 设计**：`invoke('download_asset', { assetUrl, fileName, repoId, repoFullName, version })`。`fileName` 是相对文件名（来自 asset.name），Rust 侧读取 `tauri-plugin-store` 中配置的下载目录，拼接后做路径安全校验。
2. **路径安全**：使用 `Path::file_name()` 丢弃任何目录前缀；拒绝含 `/`、`\`、`..`、`\0` 的文件名。最终路径必须在配置的下载目录之下（canonicalize 后前缀匹配）。
3. **临时文件**：下载先写入 `{filename}.ghunter.tmp`，完成后原子 `rename` 为正式文件名。下载失败则自动删除 `.tmp` 文件。
4. 使用 `reqwest` 流式下载，按 chunk 读取并通过 `tauri::EventEmitter` 发送进度事件到前端。
5. 前端 `downloads.ts` 监听事件，用 `Map<assetUrl, DownloadState>` 管理多个并发下载的状态（进度百分比、状态：downloading/completed/error）。
6. ReleasesList 组件中每个 asset 的下载按钮显示：空闲（下载按钮）→ 下载中（水平进度条 + 百分比）→ 已完成（✓ 已下载）
7. 下载完成后：写入 SQLite `download_history`，触发系统通知（`tauri-plugin-notification`），列表中标记"已下载"。
8. 错误处理：下载失败显示错误信息并提供重试按钮。

**Patterns to follow:**
- `reqwest` 流式下载 + Tauri events 官方示例
- Tauri 命令的 `#[tauri::command]` + `AppHandle` 事件发送模式

**Test scenarios:**
- Happy path: 点击下载按钮后开始下载，进度条从 0% 到 100%
- Happy path: 下载完成后 release asset 标记为"已下载"，文件存入配置目录
- Error path: 下载 URL 失效时显示错误提示
- Error path: 网络中断时显示错误提示并自动删除临时文件
- Error path: 恶意 asset 名 `../../etc/passwd` 被安全拒绝
- Edge case: 同一 asset 重复下载 — UNIQUE 约束避免重复写入下载历史

**Verification:**
- 选择一个有 release 的项目，下载一个 asset，确认文件在磁盘上存在且完整
- 同一 release 再次查看时显示"已下载"
- 下载中途断网，确认没有 `.ghunter.tmp` 残留在下载目录

---

- U6. **Integration Polish & UI Refinement**

**Goal:** 整体 UI 打磨，暗色主题完善，键盘快捷键，过渡动画，CSP 验证，确保所有流程无断裂

**Requirements:** R13, R14, R15

**Dependencies:** U4, U5

**Files:**
- Modify: `src/app.css`（完善暗色/亮色主题样式）
- Modify: `src/App.svelte`（键盘快捷键、全局错误处理、CSP 验证）
- Modify: `src/lib/components/Toast.svelte`（全局通知组件）
- Modify: `src/lib/components/DownloadProgress.svelte`（过渡动画完善）
- Modify: `src/lib/components/SearchResultCard.svelte`（hover/press 状态）

**Approach:**
1. 暗色主题：Tailwind `dark:` 前缀，监听系统 `prefers-color-scheme`，用户可手动切换（通过 `tauri-plugin-store` 持久化）。亮色模式使用默认 Tailwind 颜色（无 `dark:` 前缀），暗色模式通过 `dark:` 覆盖。
2. 键盘快捷键：
   - `⌘K` / `Ctrl+K` → 聚焦搜索框
   - `Escape` → 返回上一层（搜索列表 或 收藏列表，由导航 store 决定）
   - `⌘1` → 搜索 Tab；`⌘2` → 收藏 Tab；`⌘3` → 设置 Tab
3. 过渡动画：页面切换淡入（Svelte `transition:fade`）、列表条目入场微动效（`transition:slide`）、按钮 hover/press 反馈（CSS `:hover` + `:active` 变换）
4. 全局 Toast 通知：下载完成、错误、设置保存成功等统一展示，3 秒自动消失
5. **CSP 验证**：在 Tauri 窗口中打开 README 渲染页面，确认代码高亮显示、头像图片加载、API 请求正常，无控制台 CSP 错误
6. 整体间距、颜色、字体一致性检查
7. 确认所有错误状态在前端有对应展示（API 超时、无网络等）
8. 窗口最小宽度策略：低于 800px 时侧边栏折叠为图标模式，详情面板与搜索列表上下排列而非左右排列

**Patterns to follow:**
- Tailwind dark mode class 策略
- Svelte transition 指令（`fade`, `slide`）

**Test scenarios:**
- 暗色模式开启后所有页面元素颜色正确
- 亮色模式切换正常，无断裂
- `⌘K` 快捷键聚焦搜索框
- `Escape` 从详情页返回正确的来源页面（搜索或收藏）
- 下载完成时显示 Toast 通知
- 无网络时搜索，显示友好错误提示
- 窗口缩到 600px 宽时无水平滚动条，核心功能仍可用

**Verification:**
- 完整走一遍用户路径：搜索 → 卡片直接收藏 → 查看详情 → 下载 → 查看收藏（Escape 回来）→ 设置 Token 和下载目录 → 切换暗色 → 切换亮色，每一步交互流畅、UI 无断层
- 打开浏览器 DevTools Console，确认无 CSP 报错

---

## System-Wide Impact

- **CSP 覆盖所有外部请求**：`tauri.conf.json` 的 `security.csp` 必须允许 GitHub API（connect-src）、图片服务（img-src）、WASM（script-src）和内联样式（style-src）。改动 CSP 会影响所有前端层的资源加载。
- **Error propagation:** API 错误在 U3 层捕获并转为友好提示，U4 UI 层消费提示信息。网络错误应同时覆盖 fetch 超时和 shiki WASM 加载失败。
- **State lifecycle risks:** SQLite 写入失败（磁盘满、权限问题）需有 fallback 提示。下载临时文件在失败时必须清理。partial write 的 .tmp 文件只存在于下载中，应用启动不检查孤立文件（MVP 简化）。
- **Integration coverage:** 端到端测试（搜索到下载）依赖所有单元完成。

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| `markdown-it` 需要额外处理代码高亮与相对资源重写 | 在 `ReadmeViewer` 内统一处理，不把逻辑散落到页面层 |
| CSP 配置缺失会导致所有外部请求在 Tauri 窗口静默失败 | U1 必须配置 CSP，并在 Tauri 窗口（非浏览器 DevTools）做验证 |
| `npm create tauri-app` 模板可能生成 Svelte 4 | U1 增加 Svelte 版本验证，版本不符则升级 |
| shiki WASM 在 Tauri webview 中的兼容性 | 限制 ~15 种语言包 + 'wasm-unsafe-eval' CSP + shiki 预打包 WASM |
| Rust 侧流式下载实现和事件同步有一定复杂度 | 先做单文件下载闭环，再扩展到更完整的状态机 |
| Rust command 接收前端路径可能被利用作路径穿越 | 只接受相对文件名，Rust 侧安全校验 + canonicalize |
| 下载中断产生不完整文件 | 写入 .ghunter.tmp 临时文件，成功后重命名，失败则删除 |
| Tauri 2 某些插件 API 可能有 breaking change | 锁定具体版本号，参考官方文档 |
| GitHub API 60次/h 无 Token 限制太低 | U3 层自动检测剩余次数，低于阈值即提示配置 Token |

---

## Sources & References

- **Origin document:** [docs/brainstorms/ghunter-requirements.md](../../docs/brainstorms/ghunter-requirements.md)
- **Strategy doc:** [STRATEGY.md](../../STRATEGY.md)
- **Tauri 2:** https://v2.tauri.app/
- **tauri-plugin-sql:** https://crates.io/crates/tauri-plugin-sql
- **tauri-plugin-store:** https://v2.tauri.app/plugin/store/
- **Tauri dialog plugin:** https://v2.tauri.app/plugin/dialog/
- **Tauri notification plugin:** https://v2.tauri.app/plugin/notification/
- **markdown-it:** https://github.com/markdown-it/markdown-it
- **shiki WASM:** https://shiki.style/guide/install#bundling
