---
title: Add tag management for favorites
type: feat
status: active
date: 2026-05-17
origin: docs/brainstorms/ghunter-tags-requirements.md
---

# Add Tag Management for Favorites

## Summary

给收藏页新增完整的标签管理功能：独立 `tags` + `favorite_tags` 表、收藏页顶部标签筛选行、项目卡片标签展示、标签管理弹窗（新建/编辑/删除/合并）、标签选择器（给项目打标签），以及批量模式打标签。

---

## Problem Frame

收藏超过 50-200 个项目后，纯列表展示越来越难用——找特定项目全靠回忆名称。目前收藏页没有任何分类或筛选能力。用户需要一种轻量、灵活的方式给收藏建索引。标签系统是收藏管理类工具的标配解。

---

## Requirements

- R1. 新建 `tags` 表（SQLite）
- R2. 新建 `favorite_tags` 表（SQLite），`UNIQUE(favorite_id, tag_id)`
- R3. `src/lib/db/tags.ts` 数据层（getAllTags, createTag, updateTag, deleteTag, mergeTag, getTagsForFavorite, setTagsForFavorite, batchSetTagsForFavorite）
- R4. 收藏页顶部标签筛选行
- R5. 标签筛选行右侧管理按钮
- R6. 项目卡片底部展示标签（彩色 pill，可点击筛选）
- R7. 标签 pill 用 tag.color 20% 透明背景 + 深色文字
- R8. 标签管理弹窗（新建/编辑/删除/合并）
- R9. 标签选择器弹窗（搜索、复选、快捷新建）
- R10. 批量模式：多选 → 批量打标签
- R11. 新增 migration v6

**Origin actors:** A1 (开发者用户)
**Origin flows:** F1 (给收藏打标签), F2 (按标签筛选收藏), F3 (标签管理), F4 (批量打标签)

---

## Scope Boundaries

- 标签是收藏的子功能，集成在收藏页内，不新增 sidebar tab
- 不做智能分类（按语言/平台自动分标签）
- 不做标签层级/父子关系
- 不做 Dashboard 按标签统计
- 不拖拽排序标签，按使用次数倒序
- 不做导出/导入标签体系

---

## Context & Research

### Relevant Code and Patterns

- **Migration pattern:** `src-tauri/src/lib.rs` — 使用 `tauri_plugin_sql::Migration` 结构体，每个版本一个 `Migration { version, description, sql, kind: MigrationKind::Up }`，追加到 migrations vector。只需新增 v6
- **DB 层模式:** `src/lib/db/favorites.ts` — 纯 async 函数导出，通过 `getDb()` 获取连接，使用 `db.execute()` 和 `db.select()`。类型定义在同一个文件中
- **Store 层模式:** `src/lib/stores/favorites.ts` — `cache: Favorite[] | null` + `callbacks: Set<() => void>` + `subscribe()` + 数据变更后 `notify()` 清除 cache 并通知。标签数据用类似模式
- **i18n:** `src/lib/i18n/index.ts` — `t("key")` 按点分隔路径查找，`param` 替换 `{key}` 变量。文案加到 `favorites` 命名空间下
- **SearchResultCard:** `src/lib/pages/SearchResultCard.svelte` — 纯展示组件，通过 props 传入 `repo` 对象。建议标签直接在 `FavoritesPage` 的列表渲染层展示（不修改 SearchResultCard 的 props 签名）
- **FavoritesPage 已有布局:** 标题行 + "导入 Stars" + "检查更新" 按钮，下方直接是列表。标签筛选行将插在标题行和列表之间

---

## Key Technical Decisions

- **标签在 favorites 页面的列表渲染层直接展示** — 不用修改 SearchResultCard props，在 FavoritesPage 遍历 favorites 时，为每个项目查询标签并渲染在卡片下方。性能上：`getTagsForFavorite` 可先在 getAllTags 时批量关联查询
- **数据层不使用 store 缓存** — 标签直接在 FavoritesPage mount 时通过 `getAllTags()` 一次性加载（含各项目标签关联），由 FavoritesPage 自身状态管理。标签变更后重新从 DB 拉取
- **删除收藏时级联删除 favorite_tags** — 在 `removeFavorite` 中用子查询 `DELETE FROM favorite_tags WHERE favorite_id IN (SELECT id FROM favorites WHERE repo_id = $1 AND source = $2)`，再删 `favorites`
- **OR 多标签筛选 + 内存过滤** — 在 FavoritesPage 加载时构建 `favoriteTagsMap`，筛选用内存 JS 过滤而非 SQL 子查询。统一目前 O(N) 足够（收藏 < 1000 项），且避免 SQL 筛选与内存映射表不一致
- **favorite_tags 使用复合主键 PRIMARY KEY (favorite_id, tag_id)** — 省略多余的自增 id 列，junction 表标准设计
- **合并标签使用 INSERT OR IGNORE + DELETE 两步** — 先批量复制关联（跳过 UNIQUE 冲突），再删除源标签的旧关联和标签本身
- **i18n keys 放在 `favorites.tags.*` 命名空间下** — 标签是收藏的子功能，和 `favorites.tags` 前缀一致
- **favorite_tags 表存 favorite_id 而非 repo_id+source** — favorites 已有 id 主键，junction 表外键清晰

---

## Open Questions

### Resolved During Planning

- **[UI] 标签管理以弹窗还是独立页面？** — 弹窗（Modal），轻量、不跳转页面
- **[UI] 颜色预设方案** — 8 种预设色：蓝 `#3B82F6`、红 `#EF4444`、绿 `#10B981`、琥珀 `#F59E0B`、紫 `#8B5CF6`、粉 `#EC4899`、青 `#06B6D4`、橙 `#F97316`
- **[Data] getAllTags 返回 count** — 使用 `LEFT JOIN + COUNT + GROUP BY` 在 SQL 层计算
- **[i18n] key 组织方式** — 放到 `favorites.tags.*` 命名空间下
- **[Data] 删除收藏时级联清理** — 应用层手动清理（在 removeFavorite 中用子查询先删 favorite_tags 再删 favorites），DDL 中不声明 ON DELETE CASCADE，避免依赖 SQLite 外键 PRAGMA

### Deferred to Implementation

- **[Performance] 是否需要缓存 getAllTags + 映射表** — 先不做缓存，每次 FavoritesPage mount 时拉取。如果用户感知到延迟再优化
- **[Technical] tauri-plugin-sql 参数绑定能力** — 多 tagId 的 `IN ($1,$2,...)` 拼接方式实现时验证；`batchSetTagsForFavorite` 的多行 INSERT 是否支持也需验证
- **[Data] 标签操作的事务安全性** — `deleteTag` 和 `mergeTag` 的多步 SQL 是否需要包裹事务，实现时验证 tauri-plugin-sql 的多语句事务行为

---

## Implementation Units

- U1. **[Migration v6: tags + favorite_tags tables]**

**Goal:** 创建两个新表和对应的关联约束

**Requirements:** R1, R2, R11

**Dependencies:** None

**Files:**
- Modify: `src-tauri/src/lib.rs`

**Approach:**
- 在 migrations vector 末尾追加 version 6
- SQL:
  ```sql
  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#3B82F6',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS favorite_tags (
    favorite_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (favorite_id, tag_id)
  );
  ```
- 不在 favorite_tags 使用 `ON DELETE CASCADE`（SQLite 外键默认关闭，开启依赖于 PRAGMA）。级联删除由应用层 `removeFavorite` 手动处理（U9）
- 使用 `kind: MigrationKind::Up`

**Patterns to follow:** 现有 Migration struct（v5）的格式

**Test scenarios:**
- Migration 执行后 tags 和 favorite_tags 表正确创建
- tags.name 有 UNIQUE 约束
- favorite_tags 有 UNIQUE(favorite_id, tag_id) 约束

**Verification:**
- 应用启动正常，无 SQLite 错误
- 表结构通过 SQLite 验证

---

- U2. **[Data layer: db/tags.ts]**

**Goal:** 实现完整的标签 CRUD 数据层，供 UI 层调用

**Requirements:** R3

**Dependencies:** U1

**Files:**
- Create: `src/lib/db/tags.ts`

**Approach:**
- 定义接口 `Tag { id, name, color, created_at }` 和 `TagWithCount extends Tag { count: number }`
- 实现函数：
  - `getAllTags(): Promise<TagWithCount[]>` — `SELECT t.*, COUNT(ft.id) as count FROM tags t LEFT JOIN favorite_tags ft ON ft.tag_id = t.id GROUP BY t.id ORDER BY count DESC`
  - `createTag(name, color?): Promise<Tag>` — `INSERT INTO tags ... RETURNING *`
  - `updateTag(id, name?, color?): Promise<void>` — `UPDATE tags SET ... WHERE id = ?`
  - `deleteTag(id): Promise<void>` — `DELETE FROM favorite_tags WHERE tag_id = ?` + `DELETE FROM tags WHERE id = ?`
  - `mergeTag(sourceId, targetId): Promise<void>` — `INSERT OR IGNORE INTO favorite_tags (favorite_id, tag_id) SELECT favorite_id, $targetId FROM favorite_tags WHERE tag_id = $sourceId` 复制关联 → `DELETE FROM favorite_tags WHERE tag_id = $sourceId` 删除旧关联 → `DELETE FROM tags WHERE id = $sourceId`
  - `getTagsForFavorite(favoriteId): Promise<Tag[]>` — `SELECT t.* FROM tags t JOIN favorite_tags ft ON ft.tag_id = t.id WHERE ft.favorite_id = ?`
  - `setTagsForFavorite(favoriteId, tagIds: number[]): Promise<void>` — 先 `DELETE FROM favorite_tags WHERE favorite_id = ?`，再 INSERT 每个 tagId
  - `batchSetTagsForFavorite(favoriteIds, tagIds: number[]): Promise<void>` — 单次 `DELETE FROM favorite_tags WHERE favorite_id IN ($1,$2,...)` + 单次多行 INSERT（避免 N+1 循环），若 tauri-plugin-sql 不支持多行 INSERT 则用循环包裹在 `BEGIN/COMMIT` 事务内
- 所有操作通过统一的 `getDb()` 获取连接
- `createTag` 和 `updateTag` 对 name 做空值校验：`if (!name || !name.trim()) throw new Error('Tag name cannot be empty')`
- 所有数据操作包装 try/catch，失败时抛出清晰错误消息供 UI 层展示 toast

**Patterns to follow:** `src/lib/db/favorites.ts` 的 getDb/execute/select 模式

**Test scenarios:**
- createTag 创建后返回带有 id 的 Tag 对象
- 创建同名 tag 抛出 UNIQUE 冲突
- updateTag 只更新 name，不影响 color
- deleteTag 删除 tag 后，favorite_tags 中关联记录也被删除
- mergeTag 将源标签下所有项目合并到目标标签，源标签被删除
- setTagsForFavorite 先清空再插入，新的 tagIds 正确写入
- batchSetTagsForFavorite 多项目同时设置标签

**Verification:**
- 数据层所有函数可以独立调用并返回正确结果

---

- U3. **[Store + FavoritesPage: 标签筛选行]**

**Goal:** 收藏页顶部渲染标签筛选行，用户点击标签筛选收藏列表

**Requirements:** R4, R5, R6, R7

**Dependencies:** U2

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- FavoritesPage 加载时（`$effect`）调用 `getAllTags()` 获取所有标签列表，同时通过 `getAllFavoriteTagMappings()`（U6 方法）构建内存中的 `favoriteTagsMap: Map<number, Tag[]>`
- 标签筛选行插入在标题行下面、收藏列表上面
  - 第一行："全部"按钮（默认选中） + 每个有计数的标签 pill（彩色文字+背景，可点击）
  - 右侧小齿轮按钮 → 打开标签管理弹窗（U4）
- 选中标签时，记录 `selectedTagIds: Set<number>`
- 过滤方案：使用**内存过滤**（JS 层），利用已经加载的 `favoriteTagsMap` 判断每个 favorite 是否包含任一被选中的 tagId。收藏数量 50-200 范围，内存过滤足够高效，且避免了标签映射表（U6）与筛选层的数据源不一致
- 标签筛选行中，标签以彩色 pill 展示：使用 `color-mix(in srgb, {color}, #000 40%)` 实现降亮度的深色文字
- 当有筛选条件时显示"清除筛选"按钮
- 通过 `loadFavorites()` 获取全量数据供"全部"模式使用

**Patterns to follow:** FavoritesPage 现有的 $effect + refreshFavorites 模式

**Test scenarios:**
- 无标签时筛选行只显示"全部"
- 有标签时标签列表正确显示，含计数
- 点击单个标签筛选出正确项目
- 点击多个标签用 OR 逻辑展示
- 点击已选中标签取消选中
- 点击"全部"清除所有筛选
- 标签没有任何项目时不显示在筛选行
- 筛选结果为空时显示"没有匹配的项目"空状态 + 清除筛选按钮

**Verification:**
- 标签筛选行渲染正确，点击筛选列表更新

---

- U4. **[Tag Manager Modal: 标签管理弹窗]**

**Goal:** 新建/编辑/删除/合并标签的管理弹窗

**Requirements:** R8

**Dependencies:** U2

**Files:**
- Create: `src/lib/components/TagManagerModal.svelte`
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- 新建 Svelte 组件 `TagManagerModal.svelte`，接收 props: `{ show: boolean, onClose: () => void }`
- 弹窗内容：
  - 遮罩层 + 居中弹出框，暗色主题适配
  - 顶部标题"管理标签" + 关闭按钮（X）
  - 新建标签区域：
    - 输入框（标签名）+ 颜色选择器（预设 8 种颜色圆圈，点击选中）+ 确认按钮
    - 预设颜色方案：`#3B82F6` (blue), `#EF4444` (red), `#10B981` (green), `#F59E0B` (amber), `#8B5CF6` (purple), `#EC4899` (pink), `#06B6D4` (cyan), `#F97316` (orange)
  - 标签列表：从 `getAllTags()` 加载，按 count 倒序
    - 每行：色块 + 标签名 + 项目计数（N projects）+ [编辑按钮] [合并菜单] [删除按钮]
    - 编辑模式（点击编辑按钮切换行内编辑）：输入框改名称 + 颜色选择器改颜色 + 保存/取消
    - 合并：点击"合并到…" → 下拉/弹窗选择目标标签 → 确认后调用 `mergeTag`
    - 删除：确认对话框 → 调用 `deleteTag`
  - 每次 CRUD 操作后刷新标签列表
  - 加载状态：弹窗打开时显示 loading skeleton 直到 `getAllTags()` 返回
  - 空状态：没有任何标签时显示"还没有标签，创建一个吧"友好提示
  - 错误状态：所有 DB 操作失败时显示 toast 错误消息
  - 操作成功后调用回调通知 FavoritesPage 刷新（关闭弹窗时由 FavoritesPage 重新 getAllTags + 标签映射）
- FavoritesPage 中管理弹窗开关状态，点击齿轮按钮打开

**Patterns to follow:** 参照现有弹窗/覆盖层模式（暂无直接参考，参考 Toast 组件的数据驱动模式）

**Test scenarios:**
- 新建标签：输入名称选颜色 → 确认 → 出现在列表中，有正确计数（0）
- 编辑标签：修改名称和颜色 → 保存 → 列表更新
- 删除标签：确认后从列表消失，已关联的项目不受影响
- 合并标签 A→B：A 消失，B 的计数增加（含 A 的原项目数）
- 验证空名称不能创建
- 验证同名标签不能重复创建（UNIQUE 约束导致报错，toast 提示）
- 关闭弹窗后 FavoritesPage 刷新标签列表

**Verification:**
- 标签 CRUD 全流程正确
- 颜色选择器交互流畅

---

- U5. **[Tag Selector: 给收藏打标签]**

**Goal:** 点击项目标签区域弹出标签选择器，可搜索已有标签/新建并添加

**Requirements:** R9

**Dependencies:** U2, U4 (基础数据流)

**Files:**
- Create: `src/lib/components/TagSelector.svelte`
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- 新建 Svelte 组件 `TagSelector.svelte`，接收 props: `{ favoriteId: number, currentTagIds: number[], onClose: () => void, onSaved: () => void }`
- 弹出位置：固定在收藏卡片附近（点击标签区的按钮触发）
- 内容：
  - 顶部搜索框：输入文字过滤下方标签列表
  - 下方展示所有标签（复选框列表）：每行 [checkbox] [色块] [标签名]，已关联的打勾
  - 底部"新建标签"：如果搜索文字不匹配任何现有标签，显示"+ 创建"{搜索文字}""按钮
    - 点击后调用 `createTag(searchText)` 创建标签并立即选中
  - 关闭后主动保存（调用 `setTagsForFavorite`），但如果 `selectedTagIds` 与 `currentTagIds`（传入的 prop）相同则跳过保存
  - 加载状态：打开时显示 loading 占位
  - 空状态（无标签时）：显示"还没有标签，去标签管理页创建"的提示
  - 搜索无结果时：显示"无匹配标签"
  - 修改后通过 onSaved 回调通知 FavoritesPage 刷新
- FavoritesPage 中管理标签选择器状态：`activeTagSelector: { favoriteId, currentTagIds } | null`

**Patterns to follow:** 参照 SettingsPage 的 dropdown 模式（点击外部关闭）

**Test scenarios:**
- 打开标签选择器显示当前已选标签（打勾）
- 勾选/取消勾选标签 → 关闭后自动保存
- 搜索过滤标签列表
- 输入不存在名称 → 显示"创建新标签"入口
- 快捷创建标签后自动选中
- 点击外部/关闭按钮关闭选择器

**Verification:**
- 标签选择器正确显示当前关联
- 保存后 FavoritesPage 标签刷新

---

- U6. **[项目卡片标签展示 + 标签 pill 可点击筛选]**

**Goal:** 收藏列表中每个项目卡片展示关联标签，点击标签 pill 直接筛选

**Requirements:** R6, R7

**Dependencies:** U2, U3, U5

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- 在 FavoritesPage 的 `{#each favorites as fav}` 循环内，在 `SearchResultCard` 下方添加标签展示行
- 需要获取每个项目的标签：两种方案
  1. 在 `getAllTags()` 时同时加载所有 `(favorite_id, tag_id, tag_name, tag_color)` 映射，构建内存中的映射表 `Map<favoriteId, Tag[]>` — 更高效
  2. 逐个调用 `getTagsForFavorite()` — N+1 查询
- 采用方案 1：在 `src/lib/db/tags.ts` 新增 `getAllFavoriteTagMappings(): Promise<Array<{favorite_id, tag_id, name, color}>>`（`SELECT ft.favorite_id, ft.tag_id, t.name, t.color FROM favorite_tags ft JOIN tags t ON t.id = ft.tag_id`），构建 `favoriteTagsMap`
- 标签渲染：每个标签一个圆角 pill，用 color 20% 透明度背景 + 降亮度后的深色文字
  - `<button style="background-color: {color}33; color: color-mix(in srgb, {color}, #000 40%)" ...>标签名</button>`
  - 点击 pill → 设置 selectedTagIds 为仅该标签 → 触发筛选（同 U3 筛选逻辑）
- 方案 1 在 `getAllTags()` 时也同时获取标签映射，减少查询次数
- 关联删除收藏时同步删除 favorite_tags 记录（在 `removeFavorite` 中先删关联）
- 标签地图需在 favorites 变更时同步刷新：FavoritesPage 的 `refreshFavorites` 回调中同时调用 `getAllFavoriteTagMappings()` 重建 `favoriteTagsMap`

**Patterns to follow:** SearchResultCard 中 language color dot 的展示模式

**Test scenarios:**
- 项目有标签时显示所有关联标签 pill
- 项目无标签时不显示标签行
- 点击标签 pill 触发筛选
- 删除收藏后，favorite_tags 关联也被删除

**Verification:**
- 标签展示正确，点击 pill 筛选有效

---

- U7. **[批量模式: 多选 + 批量打标签]**

**Goal:** 收藏页支持进入批量模式，多选项目后批量打标签

**Requirements:** R10

**Dependencies:** U5 (标签选择器组件), U2 (batchSetTagsForFavorite)

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- 收藏页标题栏新增"批量管理"切换按钮（toggle switch 样式）
- 状态管理：
  - `isBatchMode: boolean`
  - `selectedFavIds: Set<number>` — 当前选中的 favorite id
- 进入批量模式后：
  - 每个项目卡片左侧显示 checkbox
  - 点击 checkbox 勾选/取消，更新 `selectedFavIds`
  - 底部浮动操作栏固定显示：
    - 已选 N 个项目
    - "打标签"按钮 → 打开 `TagSelector`（传入选中的 favoriteIds）
    - "取消选择"按钮 → 清空 `selectedFavIds`
    - "退出批量模式"按钮
- 点击"打标签"时，TagSelector 保存后调用 `batchSetTagsForFavorite(selectedFavIds, tagIds)`
- 底部浮动操作栏样式：固定在收藏列表底部（`position: sticky; bottom: 0`），灰色半透明背景

**Patterns to follow:** FavoritesPage 现有的响应式状态模式

**Test scenarios:**
- 进入批量模式，每个项目显示 checkbox
- 勾选项目后计数正确更新
- 批量打标签后所有选中项目获得该标签
- 取消选择清空已选
- 退出批量模式恢复普通列表展示
- 批量模式切换不影响筛选状态（批量模式下筛选仍有效）

**Verification:**
- 批量选择 → 打标签 → 所有项目更新标签

---

- U8. **[i18n: 新增标签相关文案 en/zh-CN]**

**Goal:** 补全标签功能的所有文案，en 和 zh-CN 双语

**Requirements:** 所有 UI 新增文案

**Dependencies:** U3, U4, U5, U6, U7

**Files:**
- Modify: `src/lib/i18n/en.ts`
- Modify: `src/lib/i18n/zh-CN.ts`

**Approach:**
- 在 `favorites` 命名空间下新增 `tags.*` 子命名空间：
  - en: `tags.filterAll: "All"`, `tags.manageTitle: "Manage Tags"`, `tags.newTag: "New Tag"`, `tags.tagName: "Tag name"`, `tags.edit: "Edit"`, `tags.delete: "Delete"`, `tags.merge: "Merge"`, `tags.mergeTo: "Merge to…"`, `tags.confirmDelete: 'Delete "{name}"? All tag associations will be removed.'`, `tags.nProjects: "{count} projects"`, `tags.searchTags: "Search tags…"`, `tags.createAndAdd: "Create \"{name}\""`, `tags.batchMode: "Batch"`, `tags.batchTag: "Tag selected"`, `tags.batchSelected: "{count} selected"`, `tags.batchDeselect: "Deselect"`, `tags.batchExit: "Exit batch"`, `tags.created: "Tag created"`, `tags.deleted: "Tag deleted"`, `tags.merged: "Tags merged"`, `tags.saved: "Tag saved"`
  - zh-CN: 对应中文翻译

**Patterns to follow:** 现有 i18n keys 结构

**Test expectations:** none — 纯文案配置，无行为变更

**Verification:**
- 所有标签 UI 显示正确语言文案

---

- U9. **[删除收藏时级联清理 favorite_tags]**

**Goal:** 用户删除收藏项目时，关联的标签记录也被清理，避免孤立数据

**Requirements:** 数据完整性

**Dependencies:** U1 (表结构)

**Files:**
- Modify: `src/lib/db/favorites.ts`

**Approach:**
- 使用子查询方式一步完成清理：
  1. `DELETE FROM favorite_tags WHERE favorite_id IN (SELECT id FROM favorites WHERE repo_id = $1 AND source = $2)`
  2. `DELETE FROM favorites WHERE repo_id = $1 AND source = $2`
- 不修改 `removeFavorite` 的函数签名，保持兼容性

**Patterns to follow:** 现有 removeFavorite 的函数签名保持不变

**Test scenarios:**
- 删除收藏后 favorite_tags 中对应记录被删除
- 无标签的收藏删除后无影响（DELETE 不影响任何行）
- 删除收藏后 favorites 表正确删除
- 从收藏页和详情页两种入口删除收藏均正确清理关联
- `removeFavorite` 函数签名不变，调用方无需修改

**Verification:**
- 收藏列表刷新后标签映射没有残留

---

## System-Wide Impact

- **Interaction graph:** `removeFavorite` 被多个地方调用（收藏页、详情页），需要确保添加级联删除后无退化
- **Error propagation:** 标签操作失败应有 toast 提醒，不阻塞用户主流程
- **State lifecycle risks:** 收藏列表刷新时需同时刷新标签映射表（`favoriteTagsMap`），避免筛选状态不一致
- **Integration coverage:** 标签筛选 SQL 与现有分页/排序功能可能存在交互，需确保筛选时不破坏列表顺序（`ORDER BY added_at DESC`）

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| 标签管理弹窗使用外键 CASCADE 但 SQLite 外键默认关闭 | 已确认采用应用层级联删除，DDL 中不使用 ON DELETE CASCADE |
| 批量操作时大量 favorite_tags INSERT 可能产生重复 | 使用 INSERT OR IGNORE + UNIQUE 约束防止重复 |
| 标签筛选 SQL 的 `WHERE id IN (subquery)` 在 favorites 表大时性能 | SQLite 本地数据库，收藏表通常 < 1000 行，性能无问题 |

---

## Sources & References

- **Origin document:** `docs/brainstorms/ghunter-tags-requirements.md`
- **Migration pattern:** `src-tauri/src/lib.rs` v5
- **DB 层模式:** `src/lib/db/favorites.ts`
- **Store 模式:** `src/lib/stores/favorites.ts`
- **FavoritesPage 布局:** `src/lib/pages/FavoritesPage.svelte`
