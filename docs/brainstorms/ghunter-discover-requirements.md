---
date: 2026-05-17
topic: ghunter-discover
---

# GHunter 随机发现 — Requirements

## Summary

在搜索页右下角增加一个浮动入口，打开 overlay 让用户按语言、stars 范围、更新时间、主题标签等规则探索 GitHub 项目——支持随机推荐和换一批，规则可以保存为后续直接使用的预设。

---

## Problem Frame

GHunter 目前覆盖了"我知道要找什么"（搜索）和"我收藏了什么"（收藏）两种场景，但缺少"我不知道要找什么但想发现好项目"的探索性场景。用户打开 GHunter 有时不是为了搜某个具体项目，而是想随便看看——最近有什么值得关注的项目？某个语言领域有什么新东西？某个主题标签下面有哪些高质量项目？

现有的搜索结果页可以加筛选条件，但本质还是"先输入关键词再过滤"，把发现挂在搜索下面会混淆搜索面板的交互状态。对发现场景来说，用户不需要关键词，需要的是"设规则 → 发现 → 感兴趣就收藏 / 查看详情"的低门槛路径。

---

## Actors

- A1. **开发者用户** — 搜索 GitHub 项目、查看详情、收藏管理项目，现扩展至随机发现场景

---

## Key Flows

- F1. **通过随机发现探索项目**
  - **Trigger:** 用户在搜索页右下角点击"发现"浮动按钮
  - **Actors:** A1
  - **Steps:**
    1. 点击浮动按钮 → 弹出发现 overlay
    2. overlay 顶部展示规则筛选器（语言 / stars 范围 / 更新时间 / 主题标签 / 来源平台）
    3. 默认使用最近一次使用的规则，首次打开使用默认规则（stars > 1000，不限语言，不限更新时间）
    4. 展示按当前规则随机获取的一个项目卡片
    5. 用户可以"换一个"重新随机抽取 → 重复步骤 4
    6. 对感兴趣的项目可以收藏、查看详情或打开 GitHub 链接
    7. 关闭 overlay 后回到搜索页
  - **Outcome:** 用户在不离开搜索页的情况下，通过设定规则发现并收藏了感兴趣的新项目

- F2. **管理发现预设**
  - **Trigger:** 用户在发现 overlay 中点击预设管理入口
  - **Actors:** A1
  - **Steps:**
    1. 打开预设管理面板
    2. 查看已有的预设列表
    3. 新建预设：填入预设名称，设定相关规则
    4. 编辑已有预设：修改规则或名称
    5. 删除不再需要的预设
    6. 选择一个预设应用，overlay 自动按该规则重新随机推荐
  - **Outcome:** 用户可以保存和切换常用的发现规则

---

## Requirements

**[Overlay 交互]**
- R1. 搜索页右下角有一个半透明浮动按钮，hover 时显示"随机发现"文字提示。API 调用中显示旋转加载动画
- R2. 点击浮动按钮弹出 overlay，覆盖搜索页内容区域。再次点击同按钮关闭 overlay（toggle 行为）
- R3. overlay 有关闭按钮或支持按 Escape 关闭，关闭后回到搜索页原始状态
- R4. overlay 与搜索页 DetailPage overlay 互斥——在发现中查看项目详情时，自动关闭发现 overlay 并打开搜索页本身的 DetailPage overlay（展示项目完整信息）。关闭 DetailPage 后自动恢复发现 overlay 之前的状态（保留当前规则和已展示项目历史）

**[规则筛选器]**
- R5. 支持筛选语言：下拉选择或自由输入编程语言名称
- R6. 支持设定 stars 范围：下限和上限，支持 0~∞（留空表示不设限）。下限不能超过上限——两者都填时做验证提示。默认下限 1000
- R7. 支持筛选更新时间：最近 1 周 / 1 个月 / 6 个月 / 1 年 / 不限制
- R8. 支持筛选主题标签（topics）：输入一个或多个标签名，组合 AND 过滤
- R9. 支持切换来源平台。初版仅 GitHub 可用，UI 预留扩展位（GitLab / Gitee 后续接入）。默认 GitHub
- R10. 每次随机抽取时，规则对应的匹配结果数（total_count）实时显示给用户（如"符合条件：2437 个项目"）

**[随机抽取逻辑]**
- R11. 使用搜索 API，按规则构造查询语句，限制排序方式为 stars desc。拿到 total_count 后，随机选取一页（页号 = random(1, max(min(total_count, 1000)/per_page))），从该页结果中取一个随机项目
- R12. "换一个"按钮在 API 调用期间显示 spinner 并禁用按钮。若随机到的页没有数据或数据不足，自动重试最多 3 次
- R13. 当前已展示过的项目不应该在同一次会话中重复出现（用 Set 记录已展示的 repo_id）

**[预设管理]**
- R14. 预设持久化存储到本地 settings store（复用已有的 Tauri plugin-store），包括预设名称和规则参数
- R15. 新建预设：当前规则另存为命名预设
- R16. 预设列表显示在 overlay 中，点击即应用
- R17. 支持编辑预设名称和删除预设
- R18. 应用自动保存最后一次使用的规则作为"最近使用"，下次打开 overlay 时恢复

**[UI 与结果展示]**
- R19. 推荐结果复用现有的 SearchResultCard 组件展示，包含收藏和查看详情功能
- R20. 无符合条件的项目时，显示友好提示并建议放宽条件
- R21. API 限频 / 网络错误时显示错误提示，不破坏 overlay 状态

---

## Acceptance Examples

- AE1. **Covers R1, R2, R5-R9.** 用户在搜索页点击右下角浮动按钮，弹出发现 overlay。默认显示 stars > 1000、不限语言、不限更新时间的规则。下方展示一个随机项目的卡片（名称、描述、stars、语言、owner）。点击"换一个"展示另一个项目。
- AE2. **Covers R6, R11.** 用户设置 stars 范围 5000-50000，语言 Python，不设更新时间限制。点击"换一个"。连续 5 次随机到的结果中，README 语言都包含 Python 且 stars 在 5000-50000 之间。符合条件的项目总数显示在界面上。
- AE3. **Covers R14-R17.** 用户将当前规则保存为名为"Python 数据分析"的预设。关闭 overlay 再重新打开，点击预设列表中的"Python 数据分析"，overlay 恢复该规则并重新随机推荐。用户可以编辑名称或删除预设。
- AE4. **Covers R4.** 用户在发现 overlay 中对随机推荐的项目点击查看详情。overlay 关闭，搜索页的 DetailPage overlay 打开展示该项目完整信息。

---

## Success Criteria

- 用户从看到浮动按钮到看到随机推荐结果不超过 2 次点击
- 每次"换一个"的响应时间不超过 2 秒（受网络影响除外）
- 发现功能零 Rust 侧改动，纯前端实现
- 所有规则筛选器有默认值，用户无需理解即可使用

---

## Scope Boundaries

- **不是个性化推荐引擎**— 不给用户的收藏历史做协同过滤或 ML 推荐，纯基于规则搜索后随机
- **不是 GitHub Trending 替代**— 不采集 Trending 数据源
- **发现预设不跨设备同步**— 纯本地存储
- **规则不包含高级组合逻辑**（AND/OR 嵌套）— 所有条件之间 AND 关系即可
- **初版只支持 GitHub 搜索 API 的 random-access 方法**— 不引入额外的数据采集或索引机制
- **随机发现仅在前 1000 条范围内抽样**— GitHub Search API 限制搜索结果最多返回前 1000 条。对于匹配大量项目的规则，随机池仅覆盖 top 1000（按 stars 排序），会偏向高 star 项目而非真正的均匀随机。此为 API 级限制，无法绕过
- **未来可扩展排序选项**— 目前固定 `sort:stars desc`，后续可考虑增加"最近更新"等排序选项以拓宽随机样本的多样性

---

## Notes

- **预设存储需 JSON 序列化** — 现有 `setSetting`/`getSetting` 只接受 string。预设包含复合字段（名称 + 多规则），需通过 `JSON.stringify`/`JSON.parse` 序列化后存入单一 key，或对 settings store 扩展结构化存取方法
- **i18n keys** — 所有发现相关文案使用 `discover.` 命名空间（约 10-15 个 key），实现时按现有模式（`search.`、`favorites.`）补充到 `en.ts` 和 `zh-CN.ts`

---

## Key Decisions

- **浮动入口（FAB）放在搜索页而非独立 Tab**— 功能最轻量，零导航改动，用户发现成本低。搜索页本身就有筛选面板和结果列表，是用户做"找项目"操作的自然位置
- **随机逻辑基于 GitHub Search API 随机翻页**— GitHub Search API 不支持 ORDER BY RANDOM()，但 `stars:>N sort:stars` 约束范围后，在搜索结果总数内随机选页取随机项的效果足够好。此方案零额外基础设施成本
- **预设使用 Tauri plugin-store（JSON）而非 SQLite**— 预设数量极少（个位数），每个预设结构简单（名称 + 4-5 个字段），不需要建新表和迁移。复用已有的 settings 存储机制
- **搜索页本身的 DetailPage overlay 自动替换发现 overlay**— 避免两层 overlay 嵌套，保证查看详情时有足够的空间展示 README 和 releases
- **主题标签使用 API 端 `topic:` qualifier 为主 + 低命中降级**— GitHub Search API 原生支持 `topic:` qualifier 做精确过滤。当 `total_count` < 50 时自动移除 topic 条件降级重试并提示用户，兼顾精度和容错

---

## Dependencies / Assumptions

- 依赖已存在的 GitHub Search API 对接（`src/lib/github/search.ts`）
- 依赖已存在的 `SearchResultCard` 组件复用展示结果
- 依赖已存在的 `_settings_ store`（Tauri plugin-store）保存预设
- 依赖已存在的 `DetailPage` 组件查看项目详情
- GitHub Search API 对未认证用户有 60次/h 的速率限制；配置 token 后可提升到 5000次/h

---

## Outstanding Questions

### Resolve Before Planning

- ~~[Affects R8] 主题标签筛选：是通过 `topic:` qualifier 在查询字符串中构造，还是在搜索结果返回后 JS 端过滤？前者更准确但受 API 支持限制，后者更灵活但可能减少随机样本空间。~~
  - **决议:** 采用混合方案。主路径使用 `topic:` qualifier 在 API 端精确过滤（GitHub Search API 原生支持）。若 `total_count` < 50，自动移除 topic 条件降级重试，并提示用户"匹配主题的项目较少"。

### Deferred to Planning

- [Affects R5] 语言下拉列表的选项来源：硬编码常见编程语言列表还是动态提取？推荐使用 combobox + 前 30 种常见语言硬编码列表
- [Affects R11][Resolved] 随机页策略的具体实现细节：当 total_count 很大时（>1000），GitHub Search API 只返回前 1000 条结果的匹配。随机页范围限定在 `min(total_count, 1000) / per_page` 内。此限制已在 Scope Boundaries 中注明
- [Affects R14] settings store 接口类型：现有 `setSetting`/`getSetting` 只接受 string，预设需 JSON 序列化后存储，或添加结构化存取方法。已在 Notes 中注明
- [Affects all][i18n] 发现功能约需 10-15 个 i18n key（`discover.` 命名空间），参考现有 `search.`、`favorites.` 模式补充

### From 2026-05-17 doc-review

- [P1] **GitHub Search API 1000 条结果上限**：随机发现会偏向高 star 项目，不适合"发现小众项目"的预期。已在 Scope Boundaries 中注明此限制
- [P2] **固定 stars desc 排序**：建议后续支持"最近更新"排序来拓宽随机样本多样性，已记入 Scope Boundaries
