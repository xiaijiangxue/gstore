---
title: GHunter Data Optimization
type: refactor
status: active
date: 2026-05-16
origin: docs/brainstorms/ghunter-data-optimization-requirements.md
---

# GHunter Data Optimization

## Summary

Add LIMIT/pagination to all list queries, truncate `body` field in inbox queries to 200 chars, and implement auto-cleanup for view_history (500 max), release_inbox (200 max), and download_history (100 max). All SQL-level changes, no frontend redesign.

---

## Requirements

- R1. All list queries must have LIMIT with pagination support
- R2. View history: auto-delete oldest entries past 500
- R3. Inbox body: return only first 200 chars on list queries
- R4. `getReadSet()` → switch to LEFT JOIN on-the-fly
- R5. Auto-cleanup: view_history (500), release_inbox (200), download_history (100)
- R6. Download history: same cleanup pattern

---

## Context & Research

### Relevant Files

| Query | File | Issue |
|-------|------|-------|
| `SELECT * FROM view_history ORDER BY viewed_at DESC` | `src/lib/db/view_history.ts:48` | No LIMIT, no pagination |
| `SELECT * FROM release_inbox ORDER BY published_at DESC` | `src/lib/db/release_inbox.ts:45` | No LIMIT, includes full `body` |
| `SELECT repo_id, tag_name FROM release_reads` | `src/lib/db/release_inbox.ts:78` | Loads all reads upfront |
| `SELECT * FROM favorites ORDER BY added_at DESC` | `src/lib/db/favorites.ts:53` | No LIMIT (but favorites are user-managed, fewer items) |
| `SELECT * FROM download_history ORDER BY downloaded_at DESC` | `src/lib/db/downloads.ts:68` | No LIMIT |

---

## Implementation Units

- U1. **View History — LIMIT + auto-cleanup**

**Files:**
- Modify: `src/lib/db/view_history.ts`

**Approach:**
- `getViewHistory(page)` — add `page` param, compute `LIMIT 50 OFFSET (page-1)*50`
- `addViewRecord()` — after insert, run `DELETE FROM view_history WHERE id NOT IN (SELECT id FROM view_history ORDER BY viewed_at DESC LIMIT 500)`
- `searchViewHistory()` — change from loading all then filtering to `SELECT * FROM view_history WHERE LOWER(full_name) LIKE $1 ORDER BY viewed_at DESC LIMIT 5`

**Test scenarios:**
- Happy path: page 1 returns newest 50 records
- Edge case: page 2 with 70 records returns 20 records (offset 50)
- Cleanup: inserting the 501st record deletes the oldest 1

**Verification:**
- `getViewHistory(1)` returns ≤50 rows
- After 500+ inserts, table stays at 500 rows

---

- U2. **Release Inbox — body truncation + LIMIT**

**Files:**
- Modify: `src/lib/db/release_inbox.ts`

**Approach:**
- `getInboxEntries(page)` — add `page` param, `LIMIT 50 OFFSET (page-1)*50`, change `SELECT *` to `SELECT id, repo_id, repo_full_name, tag_name, release_name, SUBSTR(body, 1, 200) as body, html_url, published_at, fetched_at`
- `getReadSet()` — replace with a function that directly answers "is this entry read?" via LEFT JOIN. Change `UpdatesPage.svelte` to pass entries to a `getUnreadEntries()` query instead of preloading all read IDs
- `insertInboxEntry()` — after insert, run `DELETE FROM release_inbox WHERE id NOT IN (SELECT id FROM release_inbox ORDER BY published_at DESC LIMIT 200)`

**Test scenarios:**
- Happy path: inbox body truncated to 200 chars
- Happy path: page 1 returns newest entries
- Cleanup: after 200 entries, new insert removes oldest
- Read check: LEFT JOIN returns correct read/unread status per entry

**Verification:**
- Query with page param returns limited rows
- Body field never exceeds 200 chars
- Table stays at max 200 rows

---

- U3. **Download History — LIMIT + auto-cleanup**

**Files:**
- Modify: `src/lib/db/downloads.ts` (check existing query)

**Approach:**
- `getDownloadHistory(page)` — add `page` param, `LIMIT 50 OFFSET`
- After insert, cleanup: keep newest 100

**Patterns to follow:**
- Same cleanup pattern as U1

**Test scenarios:**
- Happy path: page 1 returns newest 50 records
- Cleanup: after 100 records, new record deletes oldest 1

**Verification:**
- Queries return limited rows
- Table stays at max 100 rows

---

- U4. **Frontend — pass page params**

**Files:**
- Modify: `src/lib/pages/HistoryPage.svelte` (pass page to `getViewHistory()`)
- Modify: `src/lib/pages/UpdatesPage.svelte` (pass page to `getInboxEntries()`, update read check logic)
- Modify: `src/lib/pages/DownloadsPage.svelte` (pass page to `getDownloadHistory()`)

**Approach:**
- Add pagination UI (simple "Load More" button or page numbers at bottom) for each page
- HistoryPage already has a "Load more" pattern from SearchPage — reuse
- UpdatesPage: replace `getReadSet()` with a per-entry read check using LEFT JOIN

**Patterns to follow:**
- SearchPage.svelte "Load more" button pattern

**Test scenarios:**
- Happy path: "Load More" button loads next 50 records
- Edge case: last page with fewer than 50 records shows no "Load More"
- UpdatesPage: read/unread renders correctly without preloading all read IDs

**Verification:**
- "Load More" works for each page
- No regressions in list rendering

---

## System-Wide Impact

- **Error propagation:** All changes are SQL-level, errors fall through existing catch blocks
- **API surface parity:** All existing function signatures change (add `page` param) — callers must update
- **State lifecycle risks:** Auto-cleanup runs after each insert, safe because SQLite is single-writer

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Existing callers of `getViewHistory()` without page param will break | Update all callers in same commit; SearchPage.svelte's `searchViewHistory()` is the only other caller |
| `getReadSet()` removal affects UpdatesPage read check logic | U4 handles this — switch to per-entry LEFT JOIN |
| Cleanup SQL runs on every insert | DELETE with LIMIT on indexed id column is O(log n) — negligible on local SQLite |
