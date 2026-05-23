---
date: 2026-05-17
topic: ghunter-tags
---

# GHunter 收藏标签管理 — Requirements

## Summary

收藏多了以后，找特定项目越来越难（"我收藏过那个 Rust 写的 TUI 工具叫什么来着？"）。给收藏项目打标签，让用户建立自己的分类体系，在收藏页内按标签快速筛选、管理标签本身（新建/编辑/删除/合并）。

---

## Problem Frame

用户收藏了 50-200+ 个项目后，按添加时间倒序的列表就变成了一个"收藏垃圾场"：找东西全靠回忆名称。收藏页目前只支持简单的列表展示，没有任何分类或筛选能力。用户需要一种轻量、灵活的方式给自己的收藏建立索引。

GitHub 本身有 Topics 但那是给项目自己的，不是给用户的个人分类。同类工具（DevHub、Astral）都支持 Tag/Label 系统，这已经是收藏管理类功能的标配。

---

## Actors

- A1. **开发者用户** — 收藏了大量项目，需要分类管理和快速查找

---

## Key Flows

- F1. **给收藏打标签**
  - **Trigger:** 用户在收藏页点击某个项目的标签区域
  - **Actors:** A1
  - **Steps:** 点击 → 弹出标签选择器（可多选，支持搜索已有标签）→ 选定 → 实时保存到 SQLite → 标签显示在项目卡片上
  - **Outcome:** 用户为项目赋予一个或多个标签，此后可按标签筛选

- F2. **按标签筛选收藏**
  - **Trigger:** 用户在收藏页顶部的标签筛选行点击一个标签
  - **Actors:** A1
  - **Steps:** 点击标签 → 收藏列表过滤为只显示带有该标签的项目 → 标签高亮 → 再次点击取消筛选
  - **Outcome:** 用户快速定位到特定标签下的收藏

- F3. **标签管理（新建/编辑/删除/合并）**
  - **Trigger:** 用户点击"管理标签"按钮打开标签管理弹窗/页面
  - **Actors:** A1
  - **Steps:**
    1. 展示所有标签列表（按使用次数排序）及每个标签的项目计数
    2. 新建标签：输入名称 + 选择颜色
    3. 编辑标签：修改名称或颜色，所有用到此标签的项目自动更新
    4. 删除标签：确认后删除，不影响项目本身
    5. 合并标签：将标签 A 合并到标签 B，A 自动移除，所有 A 的项目关联到 B
  - **Outcome:** 用户可自由管理自己的标签体系，不会丢失项目数据

- F4. **批量打标签**
  - **Trigger:** 用户在收藏列表中选择多个项目
  - **Actors:** A1
  - **Steps:** 长按/勾选多个项目进入批量模式 → 选择"打标签" → 弹出标签选择器 → 选定 → 批量保存
  - **Outcome:** 一次操作给多个项目加上同一组标签

---

## Requirements

**[数据层]**

- R1. 新建 `tags` 表（SQLite）：
  - `id INTEGER PRIMARY KEY AUTOINCREMENT`
  - `name TEXT NOT NULL UNIQUE`
  - `color TEXT NOT NULL DEFAULT '#3B82F6'`（用 hex 颜色，支持自定义）
  - `created_at TEXT NOT NULL DEFAULT (datetime('now'))`

- R2. 新建 `favorite_tags` 表（SQLite）：
  - `id INTEGER PRIMARY KEY AUTOINCREMENT`
  - `favorite_id INTEGER NOT NULL`（关联 `favorites.id`）
  - `tag_id INTEGER NOT NULL`（关联 `tags.id`）
  - `UNIQUE(favorite_id, tag_id)`（一个项目不能重复加同一标签）
  - `FOREIGN KEY` 约束

- R3. 数据层 API（`src/lib/db/tags.ts`）：
  - `getAllTags(): Promise<TagWithCount[]>` — 获取所有标签及其项目计数
  - `createTag(name, color?): Promise<Tag>`
  - `updateTag(id, name?, color?): Promise<void>`
  - `deleteTag(id): Promise<void>` — 删除标签和所有关联
  - `mergeTag(sourceId, targetId): Promise<void>` — source 合并到 target，删除 source
  - `getTagsForFavorite(favoriteId): Promise<Tag[]>` — 获取某项目的所有标签
  - `setTagsForFavorite(favoriteId, tagIds: number[]): Promise<void>` — 设置某项目的标签（先删后加）
  - `batchSetTagsForFavorite(favoriteIds, tagIds: number[]): Promise<void>` — 批量设置

**[UI — 标签筛选行]**

- R4. 收藏页顶部新增标签筛选行（在"收藏"标题和操作按钮下方）：
  - 默认显示"全部"（高亮）和所有有使用次数的标签
  - 点击标签筛选时，收藏列表 `SELECT ... FROM favorites JOIN favorite_tags WHERE tag_id = ?`
  - 选中标签高亮显示，再次点击取消
  - 支持同时选中多个标签（OR 逻辑：匹配任一标签即显示）
  - 当收藏列表被筛选时，显示"清除筛选"操作

- R5. 标签筛选行右侧有一个小齿轮/管理按钮，点击弹出标签管理弹窗（modal）

**[UI — 项目标签展示]**

- R6. `SearchResultCard` 或收藏页项目卡片底部/右上显示该项目的标签（彩色圆点 + 标签名，可点击筛选）
- R7. 每个标签显示为一个小圆角 pill：背景用 tag.color（20% 透明），文字用 tag.color 加深版本

**[UI — 标签管理弹窗]**

- R8. 弹窗内容：
  - 顶部"新建标签": 输入框 + 颜色选择器（预设 8-10 种颜色）+ 确认按钮
  - 标签列表：按项目计数倒序，每行显示 [色块] 标签名 (N 个项目) + [编辑] [删除] 按钮
  - 编辑模式：行内编辑名称和颜色
  - 删除确认：确认后删除标签和所有关联记录
  - 合并功能：拖拽或选择"合并到…"将当前标签合并到目标标签
  - 弹窗右上角关闭按钮

**[UI — 标签选择器]**

- R9. 点击项目标签区域时弹出的标签选择器：
  - 顶部搜索框（搜索已有标签）
  - 下方展示所有标签（带复选框），已选的打勾
  - 底部"新建标签并添加"入口（可直接输入新标签名、快速选择颜色）
  - 关闭后自动保存（调用 `setTagsForFavorite`）

**[UI — 批量模式]**

- R10. 收藏页支持多选：
  - 进入批量模式的切换按钮（在标题栏）
  - 批量模式下每个项目卡片左侧显示 checkbox
  - 底部浮动操作栏：选择的项目数 + "打标签"按钮 + "取消选择"
  - 打标签时弹出标签选择器（选择后批量应用）

**[数据层 — 迁移]**

- R11. 新增 migration v6，执行 `CREATE TABLE tags` 和 `CREATE TABLE favorite_tags`

---

## Success Criteria

- 一个项目最多能方便地添加 10+ 个标签，UI 不拥挤
- 按标签筛选后列表更新 <50ms
- 标签管理弹窗操作流畅，CRUD 不卡顿
- 所有标签操作（增删改查）都有对应的 toast 反馈

---

## Scope Boundaries

- **不包含**: 收藏页面侧边栏的"智能分类"（按语言/平台自动分标签）—— 手工标签优先
- **不包含**: 标签层级/父子关系 —— 扁平标签足够
- **不包含**: Dashboard 上按标签统计 —— 后续可按需加
- **不包含**: 拖拽排序标签 —— 按使用次数排序即可
- **不包含**: 导出/导入标签体系

---

## Key Decisions

- **使用独立的 tags 表 +  junction 表而非 favorites 上加 tags 字段**: 支持改名、删除、合并、计数、字段唯一等"完整标签管理"所需的所有操作，迁移成本不高（就两个新表）
- **标签整合在收藏页内而非新增 sidebar tab**: 标签是收藏的子功能，保持侧边栏简洁
- **标签支持颜色**: 视觉区分度高，筛选行和管理弹窗中颜色帮助快速识别
- **OR 多标签筛选而非 AND**: "包含 A 或 B"比"同时包含 A 和 B"更实用，用户在筛选时通常想扩大范围而非缩小

---

## Dependencies / Assumptions

- 收藏页已有完整的 CRUD 和订阅模式，标签数据层遵循相同模式
- `favorites.id` 为主键，`favorite_tags` 引用的 `favorite_id` 为 `favorites.id`
- 删除收藏时需级联删除 `favorite_tags` 中的关联（应用层处理或外键 ON DELETE CASCADE）
- 当前 DB migration 框架（`tauri-plugin-sql`）支持新增表（v6 migration），不需要改旧表
- i18n 新增标签相关文案（en.ts 新增 `tags.*` 命名空间或合并到 `favorites.tags.*`）

---

## Outstanding Questions

### Resolve Before Planning

无 — 需求已足够明确。

### Deferred to Planning

- [Technical] 删除收藏时是否用外键 CASCADE 还是应用层先删关联
- [Technical] 多语言 i18n key 的组织方式（`favorites.tags.*` vs 独立 `tags.*`）
- [UI] 标签管理以弹窗（modal）还是独立页面展示
- [UI] 颜色选择器的预设颜色方案（具体 8-10 种颜色 hex 值）
- [Data] `getAllTags` 是否需要返回关联 `favorite_tags` 的计算 count（SQL `LEFT JOIN + COUNT` 或单独查询）
