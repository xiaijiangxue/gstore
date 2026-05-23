---
date: 2026-05-16
topic: ghunter-stars-import-and-release-inbox
---

# GHunter Stars Import + Release Inbox — Requirements

## Summary

在已完成的搜索→浏览→下载链路基础上，增加两个实用功能：(1) 一键导入 GitHub 星标项目为收藏，解决新用户"从头搜一遍"的 onboarding 门槛；(2) 发行版收件箱，将所有关注项目的新版本按时间线聚合展示，带已读/未读标记，真正实现"追踪更新"的产品承诺。

---

## Problem Frame

**Stars Import:** 新用户首次打开 GHunter 时，常用的 GitHub 账号已经有 20-200 个星标项目。目前必须一个一个搜索再收藏，完全抵消了"不用打开浏览器"的体验优势。实际上用户已经通过星星投票了——这些 should 就是他的初始收藏列表。

**Release Inbox:** GHunter 的策略核心是"搜索→浏览→下载→**追踪更新**"，但目前追踪更新环节最弱：用户只能手动点"检查更新"按钮，然后看一个更新列表的 toast，没有持久化的查看体验。同类工具（GithubStarsManager、Release Watcher）都有收件箱/时间线功能，这已经是这个品类的标配。

---

## Actors

- A1. **开发者用户** — 有 GitHub 账号和星标项目，希望通过 GHunter 管理收藏和获取更新

---

## Key Flows

- F1. **导入 GitHub 星标**
  - **Trigger:** 用户在收藏页点击"导入 GitHub Stars"按钮
  - **Actors:** A1
  - **Steps:** 点击 → 调用 `GET /user/starred` 分页拉取 → 逐页处理 → 批量写入收藏表 → 显示导入结果（"已导入 {N} 个项目"）
  - **Outcome:** 用户的 GitHub 星标项目全部出现在收藏列表中
  - **Prerequisite:** 用户已配置 GitHub Token

- F2. **查看发行版收件箱**
  - **Trigger:** 用户点击侧边栏的 Updates tab
  - **Actors:** A1
  - **Steps:** 加载所有关注项目 → 获取每个项目的最新 releases → 按发布时间倒序排列 → 展示未读标记 → 用户可逐条点击查看详情
  - **Outcome:** 用户在一个页面看到所有关注项目的新版本，不需要逐个手动检查

- F3. **标记已读**
  - **Trigger:** 用户点击某个更新条目或在收件箱中浏览
  - **Actors:** A1
  - **Steps:** 更新本地已读状态 → 侧边栏 badge 计数更新 → "标记全部已读"按钮清除所有未读计数
  - **Outcome:** 用户下次打开收件箱时，已看过的更新不再高亮显示

---

## Requirements

### Stars Import

- R1. 在 FavoritesPage 上提供"导入 GitHub Stars"按钮，点击后开始导入
- R2. 调用 `GET /user/starred` 分页拉取用户星标项目（每页 30 条，自动翻页）
- R3. 已存在于收藏中的项目不重复添加（`INSERT OR IGNORE`）
- R4. 导入过程中显示进度（"正在导入第 X 页，共 Y 页"）
- R5. 导入完成后显示结果统计（"成功导入 N 个项目，M 个已存在已跳过"）
- R6. 如果用户没有 token，按钮禁用，提示先配置 Token
- R7. 导入结果不覆盖或删除已有收藏

### Release Inbox

- R8. 新增侧边栏 "Updates" tab，显示所有关注项目的新版本时间线
- R9. 每次进入 Updates tab 时，自动检查所有关注项目的最新 releases（复用现有 `getReleases` 函数，使用并发限制，不阻塞 UI）
- R10. 每个条目显示：项目名、版本号、发布时间、release 说明预览（截取前 100 字）、平台匹配下载按钮
- R11. 已读/未读状态持久化到本地 SQLite（新建 `release_reads` 表：`repo_id, tag_name, read_at`）
- R12. 侧边栏 Updates tab 显示未读计数 badge
- R13. 支持"标记全部已读"按钮
- R14. 支持点击后跳转到项目详情页的 releases 标签
- R15. 支持按平台筛选（macOS/Windows/Linux/All）

---

## Success Criteria

- 一个拥有 50 个星标的用户可以在 30 秒内完成一次性导入
- 关注 20 个项目时，进入 Updates tab 的加载时间不超过 3 秒
- 未读计数在标记已读后立即刷新
- 所有功能离线可用（数据从本地 sqlite 读取）

---

## Scope Boundaries

- **自动后台轮询更新** — 不做，只在用户主动进入 Updates tab 时检查
- **系统桌面通知推送** — 不做，优先级较低
- **跨设备同步收藏/已读状态** — 不做，纯本地工具
- **AI 分类标签/智能推荐** — 不做，复杂度高且现阶段不需要
- **趋势市场中的新项目推荐** — 不做，已有 TrendingPage

---

## Key Decisions

- **Stars 导入使用已有 `githubFetch`/`@tauri-apps/plugin-http`** — 复用现有 HTTP 层，不需要新依赖
- **已读状态用 SQLite 记录** — 与现有存储策略一致，不需要引入新存储
- **Updates tab 使用懒加载（进入时才检查）** — 避免启动时不必要的 API 调用，不给用户意外的限额消耗
- **收件箱与现有 `checkForUpdates` 函数共享逻辑** — 不重复造轮子

---

## Dependencies / Assumptions

- `GET /user/starred` 需要已认证的 token（有 token 才显示导入按钮）
- GitHub API 分页返回时每页最多 30 条，大用户可能需要多次请求
- 收件箱检查的 API 配额消耗与收藏数量成正比（每检查一个项目消耗 1 次请求）
- 新增 `release_reads` 表需要一次 SQLite migration
