---
title: feat: Add analytics dashboard and project trends
type: feat
status: active
date: 2026-05-17
origin: docs/brainstorms/ghunter-analytics-requirements.md
---

# Analytics Dashboard and Project Trends

## Summary

为 GHunter 新增个人数据看板（Dashboard）和项目历史趋势图两个可视化板块。Dashboard 作为侧边栏独立标签页（可选首页），聚合本地 SQLite 数据展示收藏/下载/浏览统计、语言分布、平台来源和活动时间线。项目趋势在详情页新增"趋势"标签，展示 Star 历史曲线、Release 发布节奏和项目健康指标。引入 Chart.js 作为图表库，所有图表适配黑暗模式。

---

## Problem Frame

用户目前只能看到逐条列表式的收藏、下载和浏览历史，缺少总览视角。收藏语言分布、平台来源、近期活动趋势这些数据存在本地，但没有可视化呈现。具体项目的 Star 变化趋势、Release 频率则需要打开浏览器查看。看板和趋势填补了"一眼掌握全局"和"深度了解项目"两个断层。

---

## Requirements

**[Dashboard]**
- R1. 侧边栏新增"仪表盘"标签，支持在设置中选择作为默认启动页
- R2. 展示统计卡片：收藏数、下载数、待读更新数、浏览数，附趋势说明
- R3. 收藏项目编程语言分布图（环形图）
- R4. 收藏项目平台来源分布图（环形图）
- R5. 最近活动时间线（收藏/下载/浏览事件，按时间倒序）
- R6. 近 4 周活跃概览（柱状图）
- R13. 看板数据从 SQLite 读取，支持手动刷新

**[Trends]**
- R7. 项目详情页新增"趋势"标签页
- R8. Star 历史曲线（GitHub API；GitLab 标注暂不支持；Gitee 标注暂不支持）
- R9. Release 发布时间线

**[Cross-cutting]**
- R10. 项目健康指标（Issue 数、最近 commit 时间等）
- R11. 所有图表适配黑暗模式
- R12. 图表 hover tooltip

**Origin actors:** A1 (开发者用户)
**Origin flows:** F1 (查看个人数据看板), F2 (查看项目趋势)

---

## Scope Boundaries

- **不包含**: 自定义看板小部件拖拽布局
- **不包含**: 导出图表为图片或 CSV
- **不包含**: 项目趋势数据的本地缓存策略（计划初始实现为不缓存，每次访问重新获取；最终的缓存决策由 ce-work 确定）
- **不包含**: 项目健康度自动化诊断判定（仅展示原始指标）
- **不包含**: 项目对比分析（已从需求中移除）

---

## Context & Research

### Relevant Code and Patterns

- **Sidebar + tab routing**: `src/App.svelte` lines 19-30 (Tab type, mountedTabs, switchTab), `src/lib/components/Sidebar.svelte` lines 1-16 (tabs array, SVG icons, onTabChange pattern)
- **Detail page tab system**: `src/lib/pages/DetailPage.svelte` lines 18, 171-192 (tab union `"readme" | "releases"`, tab bar buttons, conditional content blocks)
- **Page state pattern**: `src/lib/pages/FavoritesPage.svelte` — `$state`, `$effect` for data loading, `$derived` for computed, subscribe/cleanup
- **DB layer pattern**: `src/lib/db/` — each entity module exports async functions using `getDb()` from `src/lib/db.ts`
- **Settings store**: `src/lib/stores/settings.ts` — `getSetting(key)` / `setSetting(key, value)` for persisting start page preference
- **i18n**: `src/lib/i18n/en.ts` and `zh-CN.ts` — section-based nested keys, `t("section.key", {param})`
- **Empty/Loading states**: `src/lib/pages/EmptyState.svelte`, `LoadingSkeleton.svelte`, `ErrorState.svelte`

### Institutional Learnings

- Chart.js is the most mature choice for pie, bar, and line charts with built-in dark mode and tooltip support via `chart.js` plugin
- Existing package.json has no chart dependency — must be added fresh
- svelte-chartjs wrapper is available but adds runtime overhead; a thin Svelte 5 wrapper wrapping `<canvas>` is simpler and lighter

### External References

- Chart.js documentation: pie/doughnut, bar, line chart types; `data` / `options` config object pattern
- GitHub Star History: community service at `https://api.github.com/repos/{owner}/{repo}/stargazers` (paginated) or star-history.com API

---

## Key Technical Decisions

- **Chart.js over alternatives**: Mature ecosystem, built-in dark mode via `Chart.defaults.color`, small gzip footprint (~25KB core, ~30KB with adapter). Layerchart has no Svelte 5 binding; ECharts is heavier.
- **No svelte-chartjs wrapper**: Thin wrapper component in Svelte 5 is simpler, gives full control over Chart.js instance lifecycle, avoids extra dependency. One `<canvas>` + `$effect` per chart type.
- **Star history via GitHub API**: Use `GET /repos/{owner}/{repo}/stargazers?per_page=100&page=N` with `Accept: application/vnd.github.star+json` for starred_at timestamps, aggregating on the client. For repos with >1000 stars, prefer star-history.com community API as primary data source to avoid rate limit exhaustion. GitLab and Gitee do not expose star history data — mark as unsupported for those platforms.
- **Dashboard data aggregation in-memory**: Read full favorites/download_history/view_history into memory and aggregate in JS for cross-table UNION queries (e.g., recent activity). For independent COUNT/GROUP BY queries (stats cards, language distribution, platform distribution, weekly activity), use SQL-level aggregation via `SELECT COUNT(*)` and `SELECT ... GROUP BY` — this is measurably faster than loading all rows into JS.
- **Detail trends as third tab**: Extend existing tab union in `DetailPage.svelte` to `"readme" | "releases" | "trends"`, reuse same lazy-rendering pattern. For Gitee repos, do not render the "Trends" tab button (or render it disabled) — see U6 for details.

---

## Open Questions

### Resolved During Planning

- Chart library: Chart.js selected over lighter alternatives for ecosystem maturity and dark mode support.
- No svelte-chartjs: Direct Chart.js wrapper is simpler.

### Deferred to Implementation

- Star history page size: Exact batch size for paginated stargazers API fetch. Start with 100/page, adjust based on rate limit observations.
- Dashboard refresh behavior: Auto-refresh on tab switch vs manual only. Implement manual refresh first, add auto on mount.

---

## Implementation Units

- U1. **Install Chart.js and create chart wrapper components**

**Goal:** Set up chart infrastructure with reusable wrapper components for pie, bar, and line charts

**Requirements:** R3, R4, R6, R8, R11, R12

**Dependencies:** None (directory `src/lib/charts/` must be created)

**Files:**
- Create: `src/lib/charts/` directory
- Modify: `package.json` (add `chart.js` dependency)
- Create: `src/lib/charts/ChartWrapper.svelte` — shared `<canvas>` wrapper with Chart.js lifecycle
- Create: `src/lib/charts/PieChart.svelte`
- Create: `src/lib/charts/BarChart.svelte`
- Create: `src/lib/charts/LineChart.svelte`

**Approach:**
- Install `chart.js` via npm (no wrapper library — direct Chart.js API)
- `ChartWrapper.svelte`: `<canvas bind:this={canvas}>` + `$effect` for Chart.js instance creation, update, and destroy. Props: `config` (Chart.js config object), `options` override, `dark` flag.
- Each chart type component (PieChart, BarChart, LineChart) is a thin wrapper that constructs the Chart.js config internally and delegates to ChartWrapper. Accept type-specific props (`labels`, `datasets`, `options`).
- Dark mode: read `document.documentElement.classList.contains('dark')` via `$effect`, update `Chart.defaults.color` and dataset colors reactively. Use separate light/dark color palettes for chart data.
- Tooltip: enabled by default in Chart.js, customize via `options.plugins.tooltip`.

**Patterns to follow:**
- Svelte 5 `$state` / `$effect` lifecycle pattern from existing page components. Use `$effect` cleanup function to call `chart.destroy()` on unmount. Guard against null canvas: check `if (!canvas)` before accessing Chart.js API. Use separate `$effect` for data changes (calling `chart.update()`) vs initialization (creating new Chart instance).
- `<canvas>` binding like any other DOM element in Svelte

**Test scenarios:**
- Happy: Wrapper renders canvas and initializes Chart.js instance on mount
- Happy: Chart updates when data props change (new labels/datasets trigger chart.update())
- Happy: Dark mode toggle updates chart colors reactively
- Edge: Empty datasets render gracefully (no chart drawn, no console errors)
- Edge: Component destroy calls chart.destroy() to prevent memory leaks
- Edge: Rapid prop changes debounce — Chart.js .update() called only once per tick

**Verification:**
- `npm ls chart.js` shows the dependency
- Importing PieChart in a test page renders a visible chart with correct data
- Inspect Chart.js instance in console to confirm destroy on unmount

---

- U2. **Add dashboard data aggregation queries**

**Goal:** Query local SQLite to produce aggregated data for dashboard display

**Requirements:** R2, R3, R4, R5, R6, R13

**Dependencies:** None

**Files:**
- Create: `src/lib/db/analytics.ts`

**Approach:**
- Create a single `analytics.ts` module that exports aggregation functions, following the existing `src/lib/db/` pattern:
  - `getStats()` — returns `{ totalFavorites, totalDownloads, unreadUpdates, totalViewHistory }` via `SELECT COUNT(*)`
  - `getLanguageDistribution()` — returns `[{ language, count }]` from `favorites` table, grouped by `language` via SQL, ordered by count desc. Null language goes to "Other"
  - `getPlatformDistribution()` — returns `[{ source, count }]` from `favorites` table, grouped by `source`
  - `getRecentActivity(limit: 20)` — UNION of `favorites.added_at`, `download_history.downloaded_at`, and `view_history.viewed_at` with type label, ordered by time desc
  - `getWeeklyActivity(weeks: 4)` — for each of the last 4 weeks, count downloads and favorites within that week
  - All functions use `getDb()` from `src/lib/db.ts` and return plain objects

**Patterns to follow:**
- `src/lib/db/favorites.ts` — open `getDb()`, use `db.select<T>(sql, params)`
- `src/lib/db/downloads.ts` — similar pattern for download_history queries

**Test scenarios:**
- Happy: `getStats()` returns correct counts matching manual SELECT queries
- Happy: `getLanguageDistribution()` groups correctly, null languages grouped as "Other"
- Happy: `getRecentActivity()` returns events in descending time order with proper type labels
- Edge: Empty database returns zero counts and empty arrays (not null/undefined)
- Edge: `getLanguageDistribution()` with only null languages returns "Other": N
- Edge: `getWeeklyActivity()` returns 4 entries even if some weeks have no activity

**Verification:**
- Unit-test each function against a seeded in-memory SQLite or mock db
- Return shapes match what chart components expect

---

- U3. **Build Dashboard page component**

**Goal:** Full dashboard layout with stat cards, charts, and activity timeline

**Requirements:** R2, R3, R4, R5, R6, R11, R12, R13

**Dependencies:** U1, U2

**Files:**
- Create: `src/lib/pages/DashboardPage.svelte`

**Approach:**
- Single page component following existing patterns: `$state` for data, `$effect` to load, `$derived` for computed
- Layout (top to bottom in a scrollable column):
  - **Header row**: "仪表盘" title + refresh button
  - **Stats cards row**: 4 cards in a 2x2 or 4-column grid — Favorites, Downloads, Updates, History. Each card: number (large), label, optional delta (e.g., "+3 this week")
  - **Charts row**: Language distribution (PieChart, left) + Platform distribution (PieChart, right) — side by side on wide layout, stacked on narrow
  - **Weekly activity**: BarChart showing last 4 weeks
  - **Recent activity**: Timeline list (not a chart) — each row: icon (star/download/eye), project name, relative time
- States:
  - Loading: `LoadingSkeleton` placeholders matching layout shape
  - Empty: `EmptyState` with "收藏一些项目来查看数据仪表盘" message
  - Error: `ErrorState` with retry button
  - Loaded: render layout
- Refresh: refresh button in header calls loadAll() again
- All text via `t("dashboard.*")` i18n keys
- Dark mode: chart wrappers auto-detect via `document.documentElement.classList`

**Patterns to follow:**
- `FavoritesPage.svelte` — $state array, $effect loading, EmptyState/LoadingSkeleton usage
- `UpdatesPage.svelte` — refresh/loading patterns

**Test scenarios:**
- Happy: All four stat cards display correct numbers from analytics data
- Happy: Language and platform pie charts render with correct data
- Happy: Weekly activity bar chart shows 4 bars with correct heights
- Happy: Recent activity timeline shows mixed event types sorted by time
- Happy: Refresh button reloads all data
- Edge: Empty dashboard shows EmptyState, not broken charts
- Edge: Single-favorite database renders pie chart with one segment
- Edge: All favorites have same language = single-segment pie chart
- Integration: Charts switch between light/dark palettes when theme changes

**Verification:**
- Page renders without errors in all states
- Charts are visible and correctly sized
- Clicking refresh re-fetches and updates display

---

- U4. **Integrate Dashboard into sidebar + optional start page setting**

**Goal:** Dashboard accessible from sidebar and optionally as default start page

**Requirements:** R1, R13

**Dependencies:** U3

**Files:**
- Modify: `src/App.svelte` — add "dashboard" to Tab union, mountedTabs, switchTab, keyboard shortcut, lazy-mount block
- Modify: `src/lib/components/Sidebar.svelte` — add "dashboard" tab entry with icon
- Modify: `src/lib/pages/SettingsPage.svelte` — add start page selector
- Modify: `src/lib/stores/settings.ts` — no code change needed (key-value store already accepts any key)

**Approach:**
- `App.svelte`:
  - Extend Tab type: `"search" | "favorites" | "history" | "trending" | "downloads" | "updates" | "settings" | "dashboard"`
  - Add `dashboard: false` to `mountedTabs`
  - `switchTab`: include "dashboard" in refresh logic (no refreshKey needed — data is local)
  - Add keyboard shortcut e.g. `Cmd+7` for dashboard
  - Add lazy-mount block before/after existing blocks
  - On mount, check `getSetting("defaultTab")` — if set, switch to that tab after a short delay
- `Sidebar.svelte`:
  - Add a "dashboard" entry to the `tabs` array. Icon (Heroicons outline, 24x24, stroke-width=2): `M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z` — three-bar chart icon
  - Position between "updates" and "settings" (near the bottom) for natural grouping
- `SettingsPage.svelte`:
  - Add a dropdown/select under language selector: "Start page" with options matching Tab names (excluding settings itself)
  - On change, `setSetting("defaultTab", value)`

**Patterns to follow:**
- Existing sidebar entries in `Sidebar.svelte` lines 7-14 (SVG icons, i18n labels). The `onTabChange` callback type on line 2 must also be extended with `"dashboard"`.
- Existing keyboard shortcuts in `App.svelte` lines 82-122
- Settings store `getSetting`/`setSetting` pattern from `SettingsPage.svelte`

**Test scenarios:**
- Happy: Sidebar shows dashboard icon, click switches to dashboard tab
- Happy: Setting defaultTab to "dashboard" causes dashboard to show on next app launch
- Happy: Keyboard shortcut switches to dashboard
- Edge: Switching away from dashboard and back doesn't remount (lazy mount check)
- Edge: Changing defaultTab in settings persists across app restart

**Verification:**
- Click dashboard icon in sidebar -> DashboardPage renders
- Change start page in settings -> restart -> correct tab shows
- `Cmd+7` (or assigned key) -> switches to dashboard

---

- U5. **Add i18n keys for dashboard**

**Goal:** All dashboard and trends UI strings in en and zh-CN

**Requirements:** R1-R13 (user-facing strings)

**Dependencies:** None (can be done in parallel with U1-U4)

**Files:**
- Modify: `src/lib/i18n/en.ts`
- Modify: `src/lib/i18n/zh-CN.ts`

**Approach:**
- Add `dashboard` section to both files:
  - `title`: "Dashboard" / "仪表盘"
  - `empty`: "Favorite some projects to see your dashboard" / "收藏一些项目来查看数据仪表盘"
  - `statFavorites`: "Favorites" / "收藏项目"
  - `statDownloads`: "Downloads" / "下载记录"
  - `statUpdates`: "Updates" / "待读更新"
  - `statHistory`: "History" / "浏览记录"
  - `languageDist`: "Languages" / "编程语言"
  - `sourceDist`: "Platforms" / "平台来源"
  - `weeklyActivity`: "Weekly Activity" / "每周活跃"
  - `recentActivity`: "Recent Activity" / "最近活动"
  - `trendUp`: "up {count}" / "增加 {count}"
  - `eventFav`: "Starred" / "收藏了"
  - `eventDownload`: "Downloaded" / "下载了"
  - `eventView`: "Viewed" / "浏览了"
  - `refresh`: "Refresh" / "刷新"
- Add `trends` section:
  - `tab`: "Trends" / "趋势"
  - `starHistory`: "Star History" / "Star 历史"
  - `releaseTimeline`: "Release Timeline" / "发布历史"
  - `health`: "Health" / "项目健康"
  - `notSupported`: "Trend data not available for this platform" / "此平台暂不支持趋势数据"
  - `noStars`: "No star history data" / "暂无 Star 历史数据"
  - `openIssues`: "Open Issues" / "开放议题"
  - `lastCommit`: "Last Commit" / "最近提交"
- Add `sidebar.dashboard` key: "Dashboard" / "仪表盘"
- Add `settings.startPage` key: "Start Page" / "启动页面"

**Patterns to follow:**
- Existing section structure in `en.ts` and `zh-CN.ts`
- Dot-notation key format
- `{param}` interpolation syntax

**Verification:**
- All new keys accessible via `t("dashboard.*")` and `t("trends.*")`
- Switch locale -> all new strings display correctly in target language

---

- U6. **Add Trends tab to DetailPage**

**Goal:** Third tab in project detail showing star history, release timeline, and health metrics

**Requirements:** R7, R8, R9, R10, R11, R12

**Dependencies:** U1, U5

**Files:**
- Modify: `src/lib/pages/DetailPage.svelte`
- Create: `src/lib/pages/TrendsPanel.svelte`
- Create: `src/lib/pages/ReleaseTimeline.svelte`
- Create: `src/lib/starHistory.ts` — standalone utility for fetching star history data, not a SourceAdapter method

**Approach:**
- `DetailPage.svelte` changes:
  - Extend tab union to `"readme" | "releases" | "trends"` (line 18)
  - Set tab buttons to `flex-1` for equal width regardless of label length
  - Add third tab button in tab bar (after releases button), following existing pattern
  - For Gitee repos: do NOT render the "Trends" tab button — check `repo.source` in the tab bar template and conditionally hide it
  - Add content block: `{:else if tab === "trends"}` rendering `<TrendsPanel repo={repo} />`
- `TrendsPanel.svelte`:
  - Props: `let { repo }: { repo: Repo } = $props()`
  - Layout: scrollable column with sections:
    - **Star History** (LineChart): load star history data via `starHistory.ts` utility, aggregate by month, render line
    - **Release Timeline** (custom Svelte-rendered component, not a Chart.js chart): use existing releases data, show each release as a dot on a timeline with tag_name label. Create as `src/lib/pages/ReleaseTimeline.svelte` since this is a custom HTML/CSS rendering
    - Gitee repos: show `t("trends.notSupported")` when star history cannot be loaded; Release Timeline and Health render normally when data is available
  - Data loading:
    - Star history: call `src/lib/starHistory.ts` utility function
    - Releases: already loaded by DetailPage, pass as prop or reload
    - Health: already in repo prop
- Star history utility (`src/lib/starHistory.ts`):
  - Accept `(source: Source, owner: string, repo: string): Promise<{date: string, count: number}[]>`
  - GitHub: for repos with <=1000 stars, use stargazers API with `star+json` accept header, paginate as needed. For larger repos, use star-history.com community API
  - GitLab: return empty array — no star history API available
  - Gitee: return empty array — no star history API available

**Patterns to follow:**
- Existing tab buttons in `DetailPage.svelte` lines 171-192 (conditional classes, onclick handlers)
- Data loading pattern with `$effect` and loading/error states
- `LoadingSkeleton` for loading state, `EmptyState` for no-data state

**Test scenarios:**
- Happy: Trends tab button appears and is selectable in detail page
- Happy: GitHub repo shows star history line chart with proper data
- Happy: Release timeline renders dots/labels correctly
- Happy: Health cards show accurate repo metrics
- Happy: Gitee repo does NOT show Trends tab button (tab hidden)
- Edge: Star history API returns empty (new repo with no stars) — show EmptyState
- Edge: Star history API fails — show error state with retry
- Edge: Repo has no releases — release timeline shows empty state
- Edge: Tab switches back to readme/releases and then back to trends — data reloads correctly

**Verification:**
- Navigate to a GitHub repo detail -> click Trends tab -> see star chart, release timeline, health
- Navigate to a Gitee repo detail -> Trends tab is not visible
- Rate limit error on star history -> error state with retry button. If star-history.com API is used, the error handling should accommodate its different response format.

---

## System-Wide Impact

- **Interaction graph:** `App.svelte` grows one more tab; `Sidebar.svelte` grows one more sidebar icon; `SettingsPage.svelte` adds a start-page selector; `DetailPage.svelte` adds a third tab
- **Error propagation:** Star history API failures are isolated to TrendsPanel — other tabs unaffected. Dashboard data failures surface inline with retry
- **State lifecycle risks:** Dashboard reads are pure reads, no write path. No partial-write or cleanup concerns
- **Unchanged invariants:** Existing search, favorites, downloads, history, updates, trending pages unchanged. Detail page tabs (readme/releases) unchanged — trends is purely additive

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Star history API rate limiting for repos with 10k+ stars | Paginate with delay; consider star-history.com community API as fallback |
| Chart.js bundle size exceeding 50KB gzipped budget | Use chart.js tree-shakeable build; only import required chart types (bar, line, pie, doughnut) |
| Dashboard performance with 500+ favorites/downloads | In-memory aggregation is fast for <1000 rows; if needed, add SQL-level aggregation later |
| Dark mode color scheme not matching existing app palette | Derive chart colors from Tailwind's gray/blue palette already used in the app |

---

## Documentation / Operational Notes

- New settings key `defaultTab` stored in settings.json — no migration needed
- Star history data is not cached locally; each page load fetches fresh data. Future optimization: cache in SQLite with TTL
