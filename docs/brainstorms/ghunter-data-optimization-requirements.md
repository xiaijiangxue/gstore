---
date: 2026-05-16
topic: ghunter-data-optimization
---

# GHunter 数据优化 — Requirements

## Summary

解决收藏、浏览历史、发布收件箱、下载记录等数据表越用越慢的问题。在所有列表查询上加分页、限制条数，并给大字段表（release_inbox）加自动清理策略。

---

## Problem Frame

目前所有列表查询都是全表 `SELECT * ... ORDER BY ... DESC` 无 LIMIT。当收藏 200+、浏览历史 5000+、收件箱 1000+ 时，每次进入对应页面都要全量加载全部数据到内存，再在 JS 端过滤。SQLite 本身不慢，但传输和序列化几百 KB 的 `body` 文本到前端再渲染，随着数据增长会越来越卡。

---

## Requirements

R1. 列表查询必须有 LIMIT，支持分页
R2. 浏览历史最多保留 500 条，超出时自动删除最旧的
R3. 收件箱 `release_inbox.body` 字段存储完整的 release notes，单条可能几千字。查询列表时只返回前 200 字符预览，详情用到再取
R4. `getReadSet()` 改用 LEFT JOIN 实时判断已读状态，不提前预加载全部 `release_reads`
R5. 自动清理：浏览历史超 500 条时删除最旧记录；收件箱超 200 个版本时清理旧版本
R6. 下载记录保留最近 100 条，超出清理

---

## Success Criteria

- 浏览历史 5000+ 条时，页面加载不超过 200ms
- 收件箱 500+ 条时，页面加载不超过 200ms
- 每次清理执行 SQL 耗时不超过 50ms

---

## Scope Boundaries

- **不在前端做虚拟滚动/无限滚动优化** — SQL 层面+分页就够了，Tauri 本地 SQLite 延迟极低
- **不在 release_inbox 上做增量同步** — 清理就是简单 DELETE
- **不设用户可配置的保留数量** — 先用硬编码的合理值，用户提到再说
