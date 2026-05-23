---
date: 2026-05-17
topic: ghunter-analytics
---

# GHunter 数据可视化与分析

## Summary

为 GHunter 新增两个可视化板块：个人数据看板（Dashboard）和项目历史趋势图，让用户在不离开桌面的情况下掌握自己的使用数据、了解项目的发展轨迹。

---

## Problem Frame

用户目前查看收藏、下载历史、浏览历史时只能看到逐条列表，缺少一个总览视角。收藏了 100+ 个项目，但语言分布如何、哪个平台来源最多、最近活动节奏如何——这些只能凭感觉。对于具体项目，Star 是在涨还是跌、Release 发布频率如何、对比两个相似项目该选哪个——这些信息现在需要打开浏览器去 GitHub 页面或者第三方工具看。GHunter 已经掌握了本地的收藏、下载和浏览数据，也有通过 API 查询项目数据的通道，但缺少一个把这些数据整合展示的界面。

---

## Actors

- A1. **开发者用户**: 使用 GHunter 搜索、收藏、下载和管理项目，需要数据洞察辅助决策

---

## Key Flows

- F1. **查看个人数据看板**
  - **Trigger:** 用户点击侧边栏"仪表盘"标签或应用启动时自动显示
  - **Actors:** A1
  - **Steps:** 看板展示统计卡片（收藏数/下载数/待读更新数/浏览数）→ 编程语言分布图 → 平台来源分布图 → 最近活动时间线 → 每周活跃概览
  - **Outcome:** 用户一眼了解自己的使用概况和数据分布
  - **Covered by:** R1-R6

- F2. **查看项目趋势**
  - **Trigger:** 用户在项目详情页点击"趋势"标签或入口
  - **Actors:** A1
  - **Steps:** 进入趋势页 → 加载并渲染 Star 历史曲线图 → 展示 Release 发布时间线 → 展示项目健康指标（Issue 响应、PR merge）
  - **Outcome:** 用户了解该项目的发展轨迹和社区活跃度
  - **Covered by:** R7-R10

---

## Requirements

**[个人数据看板]**
- R1. 看板作为应用可选首页，侧边栏新增"仪表盘"标签，同时可用作启动时默认页面
- R2. 展示统计卡片：收藏项目总数、下载记录数、待读更新数、浏览历史数，每张卡片附带简短趋势说明（如"较上周 +3"）
- R3. 编程语言分布图：基于收藏项目的 language 字段，以饼图或环形图展示各语言占比
- R4. 平台来源分布图：基于收藏项目的 source 字段（GitHub/GitLab/Gitee），以饼图或环形图展示各平台占比
- R5. 最近活动时间线：展示最近的收藏、下载、浏览事件，按时间倒序排列（最多 20 条），每条显示事件类型、项目名和时间
- R6. 每周活跃概览：以柱状图展示近 4 周的收藏/下载活动数量，帮助用户了解自己的使用节奏

**[项目历史趋势]**
- R7. 在项目详情页新增"趋势"标签页，展示该项目的可视化趋势数据
- R8. Star 历史曲线：通过 GitHub Star History API、GitLab 项目统计 API 获取并绘制星标增长曲线；对 Gitee 项目，标注"暂不支持"或隐藏该功能
- R9. Release 发布时间线：基于该项目的 release 数据（已通过 release_inbox 或 API 获取），以散点图或甘特图展示发布时间线
- R10. 项目健康指标：展示 Issue 开放数、PR 合并率、最近 commit 时间等指标，以仪表盘式微卡片呈现

**[图表与交互]**
- R11. 所有图表支持黑暗模式适配，颜色主题跟随系统/应用设置
- R12. 图表 hover 时显示具体数值 tooltip
- R13. 看板数据在页面加载时从本地 SQLite 读取，刷新按钮支持手动刷新

---

## Success Criteria

- 用户打开 Dashboard 能在 <200ms 内看到完整的统计数据和图表（纯本地数据）
- 趋势页加载 Star 历史数据后能在 <1s 内渲染完成
- 引入的图表库打包后体积增量 <50KB gzipped

---

## Scope Boundaries

- **不包含**: 自定义看板小部件拖拽布局 —— 看板固定布局即可
- **不包含**: 导出图表为图片或 CSV —— 后续可按需补充
- **不包含**: 项目趋势的数据本地缓存策略 —— 由实现层决定，不需要在需求层面定义
- **不包含**: 项目健康度诊断的阈值判定逻辑（如"项目健康/需关注/已停滞"三色标签）—— 先展示原始指标，不做自动化判定

---

## Key Decisions

- **个人看板作为可选首页**: 用户可在设置中选择启动时默认显示看板还是搜索页，不为所有用户强制改变现有体验
- **使用外部图表库而非自绘 SVG**: 引入成熟的轻量图表库（如 Chart.js 或 Layercake）以降低开发成本，待实现时由 ce-plan 决定具体选型
- **Gitee 趋势功能受限**: Gitee 没有公开的 Star 历史 API，此平台项目趋势功能标记为"暂不支持"

---

## Dependencies / Assumptions

- 需要引入一个前端图表库（当前 package.json 中无图表依赖）
- `favorites`、`download_history`、`view_history`、`release_inbox` 表的 schema 已经包含所需字段（language、source、stars、downloaded_at 等均已存在）
- 假设 `favorites` 表在有数据显示时不会为空——看板空状态需友好处理
- GitHub Star History API 使用 `https://api.github.com/repos/{owner}/{repo}/stargazers` 或 star-history 社区服务
- GitLab 项目统计 API 需要通过 `https://gitlab.com/api/v4/projects/{id}/star_count` 等端点获取

---

## Outstanding Questions

### Resolve Before Planning

- [Affects R1] [已解决] 看板作为独立标签页（侧边栏新增"仪表盘"），用户在设置中选择启动时默认显示的标签页。
