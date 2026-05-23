---
title: GHunter Stars Import + Release Inbox
type: feat
status: active
date: 2026-05-16
origin: docs/brainstorms/ghunter-stars-inbox-requirements.md
---

# GHunter Stars Import + Release Inbox

## Summary

Add two features: (1) one-click import of GitHub starred repos into local favorites, and (2) a Release Inbox tab that aggregates new releases from all favorited repos in a chronological timeline with read/unread tracking. All frontend-only changes with a single SQLite migration.

---

## Problem Frame

New GHunter users have 20-200 starred GitHub repos that must be manually re-searched and favorited — the opposite of the "no browser needed" promise. Separately, the product's "track updates" value proposition is unfulfilled: users can only manually check for updates via a button that returns a single toast, with no persistent inbox or read tracking. Competitors (GithubStarsManager, Release Watcher) already treat these as table-stakes features.

---

## Requirements

Carried from origin (`docs/brainstorms/ghunter-stars-inbox-requirements.md`):

- R1. "Import GitHub Stars" button on FavoritesPage
- R2. Call `GET /user/starred` with automatic pagination (100 per page)
- R3. Skip duplicates via `INSERT OR IGNORE`
- R4. Show import progress ("Importing page X...")
- R5. Show result stats ("Imported N, M already existed")
- R6. Button disabled without token
- R7. Does not overwrite existing favorites
- R8. New "Updates" tab in sidebar
- R9. Auto-check all favorites for new releases on tab visit (concurrent, non-blocking)
- R10. Each inbox item: project name, version, time, release note preview (100 chars), platform-matched download button
- R11. Read/unread state persisted in SQLite (`release_reads` table)
- R12. Sidebar badge with unread count
- R13. "Mark all read" button
- R14. Click navigates to project detail page's releases tab
- R15. Platform filter (macOS/Windows/Linux/All)

**Origin actors:** A1 (developer user)
**Origin flows:** F1 (import stars), F2 (view inbox), F3 (mark read)

---

## Scope Boundaries

- **Automatic background polling** — deferred (manual refresh on tab visit only)
- **Desktop OS notifications** — deferred (lower priority)
- **Cross-device sync** — deferred (pure local tool)
- **AI classification / smart recommendations** — deferred (complex, not yet needed)

---

## Context & Research

### Relevant Code and Patterns

| What | File | Pattern |
|------|------|---------|
| GitHub API client | `src/lib/github/client.ts` | `githubFetch<T>(path)` with auth header |
| Existing releases fetch | `src/lib/github/releases.ts` | `getReleases(owner, repo, page)` |
| Favorites CRUD | `src/lib/db/favorites.ts` | `addFavorite()`, `INSERT OR IGNORE` |
| View history CRUD | `src/lib/db/view_history.ts` | Pattern for DB-based CRUD module |
| Tab registration | `src/App.svelte` line 17 | `type Tab = "search" | "favorites" | ...` |
| Sidebar template | `src/lib/components/Sidebar.svelte` | `$derived(tabs)` array + `{#each}` |
| SQLite migrations | `src-tauri/src/lib.rs` | `Migration { version, description, sql, kind }` |
| DB helper | `src/lib/db.ts` | `getDb()` singleton |
| Existing update checker | `src/lib/updateChecker.ts` | Concurrent release checks across all favorites |

### Existing Patterns

- Tab lazy-mounting: `mountedTabs[tab]` flag in `App.svelte`
- Sidebar has `activeTab` prop but no badge/badgeCounts prop yet — needs to be added
- All tabs use `{#if mountedTabs.X}` conditional rendering pattern
- Keyboard shortcuts Cmd+1-6 are hardcoded in `App.svelte` switch — new tab won't get shortcut slot

---

## Key Technical Decisions

- **Inbox stores fetched releases locally** rather than checking on every visit — keeping release_check_results in a `release_inbox` SQLite table so data persists, with a "Refresh" button to re-check
- **Reuse `checkForUpdates` concurrency pattern** (worker pool of up to 3) for the inbox refresh logic
- **Sidebar badge via new `unreadCount` prop** — simplest path, no need for a generic badge system
- **No keyboard shortcut for Updates tab** — Cmd+7 is awkward, user can click sidebar
- **Use `githubFetch` for starred import** — already handles auth and rate limits

---

## Implementation Units

- U1. **Stars Import — API client**

**Goal:** Add a `getStarredRepos()` function that fetches starred repos with pagination support.

**Requirements:** R2

**Dependencies:** None

**Files:**
- Create: `src/lib/github/starred.ts`

**Approach:**
- Create `getStarredRepos(page: number = 1)` that calls `GET /user/starred?page=${page}&per_page=100` via `githubFetch`
- Return the typed array and caller handles pagination

**Patterns to follow:**
- `src/lib/github/releases.ts` — same `githubFetch` wrapping pattern

**Test scenarios:**
- Happy path: returns starred repos as `GitHubRepo[]`
- Error path: no token or expired token — `githubFetch` throws `GitHubError` with `isRateLimit` flag
- Edge case: zero starred repos — returns empty array

**Verification:**
- Function exported and callable, pagination URL constructed from page param

---

- U2. **Stars Import — UI (FavoritesPage)**

**Goal:** Add "Import GitHub Stars" button to FavoritesPage with progress and result display.

**Requirements:** R1, R3, R4, R5, R6, R7

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`

**Approach:**
- Add a "Import GitHub Stars" button in the header area, alongside existing "Check Updates" button
- Button disabled when no token configured (detect from settings store) or when import is in progress
- On click: start importing page by page (up to ~10 pages for most users), show "Importing page X..." progress
- After each page, call `addFavorite()` for each repo (uses `INSERT OR IGNORE` so duplicates are skipped)
- On completion: show toast "Imported {N} projects, {M} already existed"
- If an error occurs mid-import: show error toast, import stops at current page (partial import is preserved)
- Refresh the favorites list after import completes

**Patterns to follow:**
- Existing `Check Updates` button pattern for button placement and loading state
- `src/lib/db/favorites.ts` `addFavorite()` for INSERT OR IGNORE behavior

**Test scenarios:**
- Happy path: user with token and starred repos clicks import -> progress shown, completion toast with counts
- Edge case: no token -> button disabled with tooltip "Configure GitHub Token in Settings"
- Edge case: zero starred repos -> toast "No starred repos found"
- Error path: token expired mid-import (page 3 fails) -> partial import preserved, error toast
- Integration: after import, favorites list updates to show newly imported repos

**Verification:**
- Import button visible and functional
- Starred repos appear in favorites after import
- Existing favorites not duplicated or removed

---

- U3. **Release Inbox — Migration + DB module**

**Goal:** Add SQLite migration for `release_inbox` and `release_reads` tables, and create the DB CRUD module.

**Requirements:** R11

**Dependencies:** None

**Files:**
- Modify: `src-tauri/src/lib.rs` (add migration version 4)
- Create: `src/lib/db/release_inbox.ts`

**Approach:**
- Add migration version 4 in `src-tauri/src/lib.rs`:
  ```sql
  CREATE TABLE IF NOT EXISTS release_inbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    repo_full_name TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    release_name TEXT,
    body TEXT,
    html_url TEXT,
    published_at TEXT NOT NULL,
    fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(repo_id, tag_name)
  );
  CREATE TABLE IF NOT EXISTS release_reads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id INTEGER NOT NULL,
    tag_name TEXT NOT NULL,
    read_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(repo_id, tag_name)
  );
  ```
- Create `src/lib/db/release_inbox.ts` with CRUD:
  - `insertInboxEntry()` — upsert a release into inbox
  - `getInboxEntries()` — all entries ordered by published_at DESC
  - `markAsRead(repo_id, tag_name)` — insert into release_reads
  - `markAllAsRead()` — insert for all current inbox entries
  - `getUnreadCount()` — count of inbox entries not in release_reads

**Patterns to follow:**
- `src/lib/db/view_history.ts` — same `getDb()` pattern, parameterized queries

**Test scenarios:**
- Happy path: insert entry -> query returns entry
- Edge case: duplicate insert (same repo_id + tag_name) -> no error, no duplicate row
- Happy path: mark as read -> unread count decreases
- Edge case: mark all as read -> unread count is 0

**Verification:**
- Migration runs without error
- CRUD functions work correctly against SQLite

---

- U4. **Release Inbox — Refresh Logic**

**Goal:** Create the logic that checks all favorited repos for new releases and populates the inbox.

**Requirements:** R9

**Dependencies:** U3

**Files:**
- Create: `src/lib/updateInbox.ts`

**Approach:**
- Create `refreshInbox()` async function:
  1. Load all favorites
  2. For each, call `getReleases(owner, repo, 1)` with concurrency pool of 3 (same pattern as `checkForUpdates`)
  3. For the latest release of each repo, call `insertInboxEntry()`
  4. Return summary (how many new entries added)
- Reuse the existing worker/concurrency pattern from `updateChecker.ts`

**Patterns to follow:**
- `src/lib/updateChecker.ts` — concurrent worker pool pattern

**Test scenarios:**
- Happy path: 5 favorites with releases -> inbox populated with 5 entries
- Edge case: release already in inbox -> no duplicate (UNIQUE constraint)
- Edge case: check twice -> existing entries are updated, no new duplicates

**Verification:**
- Calling `refreshInbox()` populates the release_inbox table
- Repeated calls do not create duplicates

---

- U5. **Release Inbox — Sidebar + UpdatesPage tab**

**Goal:** Register the new "Updates" tab in the sidebar, add badge support, and create the UpdatesPage component.

**Requirements:** R8, R10, R12, R13, R14, R15

**Dependencies:** U3, U4

**Files:**
- Modify: `src/App.svelte` (add `updates` to Tab type, mountedTabs, conditional render block)
- Modify: `src/lib/components/Sidebar.svelte` (add updates tab entry, add `unreadCount` prop, badge rendering)
- Create: `src/lib/pages/UpdatesPage.svelte` (inbox component)
- Modify: `src/lib/i18n/en.ts` (sidebar.updates key)
- Modify: `src/lib/i18n/zh-CN.ts` (sidebar.updates key)

**Approach:**
- **App.svelte:**
  - Add `"updates"` to `type Tab` union
  - Add `updates: false` to `mountedTabs` initial state
  - Add `{#if mountedTabs.updates}` render block
  - Import `UpdatesPage` component
  - On tab switch to "updates": call `refreshInbox()` and `getUnreadCount()`
- **Sidebar.svelte:**
  - Add `unreadCount` prop
  - Add updates tab entry with inbox icon (bell or mail icon SVG path)
  - In the button template: wrap SVG icon in a relative div, conditionally render badge with `unreadCount` value
- **UpdatesPage.svelte:**
  - On mount: load inbox entries via `getInboxEntries()`, load unread set
  - Display entries in reverse chronological order (newest first)
  - Each entry shows: repo full_name, tag_name, published_at (relative time), release body preview (100 chars truncated)
  - Each entry has a download button (reuse platform-matching flow from FavoritesPage)
  - "Mark All Read" button in header
  - Platform filter chips (macOS/Windows/Linux/All)
  - Clicking entry: mark as read, navigate to DetailPage's releases tab
  - Unread entries visually distinct (bold title, blue indicator dot)
- **Badge:**
  - Sidebar reads `unreadCount` from store/state
  - Passed from App.svelte which loads it via `getUnreadCount()`
  - Updated after refreshInbox completes

**Patterns to follow:**
- FavoritesPage.svelte for download button pattern
- SearchPage.svelte for the navigation/re-direct patterns
- Existing Sidebar button template for the update tab entry

**Test scenarios:**
- Happy path: 3 unread releases -> sidebar shows badge "3", entries marked with unread dot
- Happy path: click "Mark All Read" -> badge disappears, all entries show as read
- Happy path: click an unread entry -> marks as read, navigates to detail page
- Edge case: zero entries -> empty state message "No updates yet"
- Edge case: filter by platform -> only entries with matching platform assets shown
- Edge case: entering tab triggers refresh -> inbox updated, badge updates

**Verification:**
- Updates tab visible in sidebar
- Badge shows unread count and updates correctly
- Inbox displays populated entries after refresh
- Marking read works and badge updates
- Download button on entries works
- Platform filter works

---

## System-Wide Impact

- **Error propagation:** GitHub API failures during starred import or inbox refresh show toasts, don't crash the app
- **API surface parity:** No existing APIs modified
- **State lifecycle risks:** Stars import is idempotent (INSERT OR IGNORE). Inbox refresh is idempotent (UNIQUE constraint). Both safe to retry.
- **Unchanged invariants:** Existing favorites, search, downloads, history tabs unchanged. Tab switch behavior preserved.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Large star count (500+) may take many API calls | Use 100 per page; show progress. Each page = 1 call, 500 stars = 5 calls |
| Inbox refresh with 50+ favorites consumes 50+ API calls (50% of hourly quota) | Use concurrency limit of 3; show "Refreshing..." with progress. User controls when to refresh |
| Migration version 4 may collide with other branch | Use next available version number (check current max in lib.rs) |

---

## Sources & References

- **Origin document:** `docs/brainstorms/ghunter-stars-inbox-requirements.md`
- Related code: `src/lib/github/releases.ts`, `src/lib/updateChecker.ts`, `src/lib/db/favorites.ts`
