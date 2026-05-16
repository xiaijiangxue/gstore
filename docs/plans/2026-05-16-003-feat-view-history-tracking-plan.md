---
title: feat: Add view history tracking for repo detail access
type: feat
status: active
date: 2026-05-16
---

# feat: Add view history tracking for repo detail access

## Summary

Add an automatic view history that records each project detail view (when the user clicks a repo to see its README/releases), persists it in SQLite, and provides a dedicated History tab in the sidebar to browse past views. This mirrors the existing favorites model but is automatic — no explicit user action required.

---

## Problem Frame

The app tracks downloads and favorites, but there is no record of which projects the user has explored. Users who browse many repos during a session have no way to recall which ones they opened or retrace their steps. A passive view history fills this gap.

---

## Requirements

- R1. When a user opens a repo's detail page (from search results or favorites), the repo is automatically recorded in the view history
- R2. Repeated views of the same repo update its timestamp and move it to the top (no duplicate entries)
- R3. The history is displayed in a new "History" sidebar tab, ordered most-recent-first
- R4. The history page reuses the existing `SearchResultCard` component for visual consistency
- R5. The history supports clearing all entries

---

## Scope Boundaries

- No search history — only repo detail views are tracked
- No URL-based routing — existing in-app navigation pattern is preserved
- No per-item delete — only a full clear action is provided initially

---

## Context & Research

### Relevant Code and Patterns

- **Existing DB access pattern:** `src/lib/db/favorites.ts` and `src/lib/db/downloads.ts` — each provides typed CRUD functions wrapping `getDb()` from `src/lib/db.ts`
- **SQLite migration pattern:** `src-tauri/src/lib.rs` — migration v1 creates `favorites` and `download_history` tables
- **Detail page entry points:** `SearchPage.svelte:82-88` (`selectRepo`), `FavoritesPage.svelte:22-43` (`openDetail`) — both set `selectedRepo` which triggers `<DetailPage>` rendering
- **Tab/page registration:** `App.svelte` — `activeTab` state + `class:hidden` switching; `Sidebar.svelte` — `tabs` array with id/label/icon
- **Page component for lists:** `FavoritesPage.svelte` — the closest model: loads items on mount, displays via `SearchResultCard`, supports navigation to DetailPage
- **SQLite upsert pattern:** `INSERT OR REPLACE INTO view_history ...` — differs from `download_history`'s `INSERT OR IGNORE`; we want updates on repeat views, not silent drops

### Institutional Learnings

- All DB access goes through `getDb()` lazy singleton in `src/lib/db.ts`
- New SQLite version requires a new `Migration` entry in the `migrations` vec in `lib.rs` — the `tauri_plugin_sql` migration runner applies them in order
- DetailPage mounts/unmounts with `selectedRepo` state changes — the view record call belongs in `DetailPage`'s `$effect`, not in the calling page, because the same component is used from both Search and Favorites

---

## Key Technical Decisions

- **Upsert (INSERT OR REPLACE) rather than INSERT:** The `view_history` table has a `UNIQUE(repo_id)` constraint. Opening the same repo again updates the timestamp rather than creating a duplicate. This keeps the history list concise and always shows the latest access time.
- **Record in DetailPage's `$effect`:** The view record call goes inside DetailPage alongside the existing `isFavorite` check (line 58). This automatically covers both entry points (search result click + favorites click) since both render `<DetailPage>`.
- **History tab as new sidebar entry:** Following the same pattern as Search / Favorites / Settings — a new `"history"` tab in `activeTab` type, a `HistoryPage` component, and a clock icon in Sidebar.

---

## Open Questions

### Resolved During Planning

- **Delete behavior:** R5 initially deferred per-item delete. On review, a full clear is sufficient for v1. Per-item delete can be added later if needed.
- **What to show on the History page:** Each entry shows repo avatar, full_name, description, language, stars — exactly what `SearchResultCard` already renders. The `viewed_at` field is not displayed in the card but is used for ordering.

### Deferred to Implementation

- None — scope is well-bounded and all decisions are captured above.

---

## Implementation Units

- U1. **[Add `view_history` table migration]**

**Goal:** Create the SQLite table and its JS type/CRUD module, following the existing `favorites.ts` / `downloads.ts` patterns.

**Requirements:** R1, R2

**Dependencies:** None

**Files:**
- Modify: `src-tauri/src/lib.rs` — add migration v2 creating `view_history` table
- Create: `src/lib/db/view_history.ts` — export `ViewRecord` type, `addViewRecord()`, `getViewHistory()`, `clearViewHistory()` functions

**Approach:**
- Table schema: `id INTEGER PRIMARY KEY AUTOINCREMENT`, `repo_id INTEGER UNIQUE NOT NULL`, `full_name TEXT`, `owner TEXT`, `avatar_url TEXT`, `description TEXT`, `language TEXT`, `stars INTEGER DEFAULT 0`, `html_url TEXT`, `viewed_at TEXT NOT NULL DEFAULT (datetime('now'))`
- `addViewRecord()` uses `INSERT OR REPLACE INTO view_history (repo_id, full_name, owner, avatar_url, description, language, stars, html_url) VALUES (...)` — the UNIQUE constraint on `repo_id` means repeat views update the existing row
- `getViewHistory()` — `SELECT * FROM view_history ORDER BY viewed_at DESC`
- `clearViewHistory()` — `DELETE FROM view_history`
- All functions follow the exact same `async` / `getDb()` pattern as `favorites.ts`

**Patterns to follow:**
- `src/lib/db/favorites.ts` — type definition, function signatures, INSERT/ SELECT patterns

**Test scenarios:**
- Happy path: calling `addViewRecord()` with a repo inserts a row; calling it again with the same `repo_id` updates `viewed_at` but does not duplicate
- Happy path: `getViewHistory()` returns rows in DESC `viewed_at` order
- Edge case: `clearViewHistory()` deletes all rows; subsequent `getViewHistory()` returns empty
- Edge case: `addViewRecord()` with a repo that was previously cleared re-inserts correctly

**Verification:**
- `view_history` table exists in the SQLite database
- CRUD functions work correctly end-to-end

---

- U2. **[Record view in DetailPage]**

**Goal:** When DetailPage mounts, automatically record the repo in the view history.

**Requirements:** R1, R2

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/DetailPage.svelte` — import and call `addViewRecord` in the `$effect` block

**Approach:**
- Import `addViewRecord` from `../db/view_history`
- Inside the existing `$effect` at line 23, after or alongside the `isFavorite` check (line 58), call `addViewRecord()` with the repo data
- The call is fire-and-forget — no loading state needed, no UI change

**Patterns to follow:**
- Line 58: `isFavorite(repo.id).then((v) => (isFav = v))` — the same fire-and-forget `.then()` style

**Test scenarios:**
- Happy path: navigating to any repo detail (from search or favorites) triggers `addViewRecord` with the correct repo data
- Edge case: going back and re-selecting the same repo updates the `viewed_at` timestamp
- Edge case: if `addViewRecord` fails (DB error), the detail page continues to render normally — no user-visible error

**Verification:**
- After viewing a repo's detail, `view_history` table contains the entry
- Switching tabs and coming back to view a different repo creates a second entry

---

- U3. **[Create HistoryPage component]**

**Goal:** A new page that displays the view history, following the same pattern as FavoritesPage.

**Requirements:** R3, R4

**Dependencies:** U1

**Files:**
- Create: `src/lib/pages/HistoryPage.svelte`

**Approach:**
- Mirror `FavoritesPage.svelte` structure:
  - On mount, load history via `getViewHistory()`
  - Map each `ViewRecord` to the `GitHubRepo` shape needed by `SearchResultCard`
  - Support clicking a history entry to open `DetailPage` (with `onBack` returning to history)
  - Show `EmptyState` when history is empty
  - Add a "Clear History" button in the header area that calls `clearViewHistory()` and refreshes the list
  - Show `LoadingSkeleton` while loading

**Patterns to follow:**
- `src/lib/pages/FavoritesPage.svelte` — loading pattern, `openDetail` mapping, `selectedRepo` / `backToList` navigation, `SearchResultCard` usage
- `SearchResultCard` only needs `repo`, `isFavorite`, `onToggleFavorite`, `onSelect` — but for history entries, `isFavorite` can be `false` or we can check the actual favorite status

**Test scenarios:**
- Happy path: history with items shows each entry as a SearchResultCard, most-recent-first
- Happy path: clicking a history entry opens DetailPage with the correct repo data
- Happy path: clicking "Clear History" removes all entries and shows EmptyState
- Edge case: empty history shows EmptyState with an appropriate message ("No view history yet")
- Edge case: history item's repo is the same as a favorited repo — the card shows correct favorite star state (can call `isFavorite` in the `$effect`)

**Verification:**
- History page renders correctly with test data
- Navigation from history → detail → back works without errors

---

- U4. **[Register History tab and page in the shell]**

**Goal:** Wire the HistoryPage into the sidebar navigation and App shell.

**Requirements:** R3

**Dependencies:** U3

**Files:**
- Modify: `src/App.svelte` — add `"history"` to `activeTab` type union, import `HistoryPage`, add `class:hidden` div, register keyboard shortcut (Cmd+4)
- Modify: `src/lib/components/Sidebar.svelte` — add a History tab with clock icon to the `tabs` array

**Approach:**
- In `Sidebar.svelte`: add `{ id: "history" as const, label: "History", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" }` to the tabs array (clock icon SVG path)
- In `App.svelte`:
  - Change `activeTab` type to `"search" | "favorites" | "settings" | "history"`
  - Import `HistoryPage`
  - Add `<div class:hidden={activeTab !== "history"}><HistoryPage /></div>` in the main content area
  - Add `case "4": e.preventDefault(); switchTab("history"); break;` for keyboard shortcut

**Patterns to follow:**
- All other tab registrations in `App.svelte` and `Sidebar.svelte` follow this exact structure

**Test scenarios:**
- Happy path: clicking the History icon in the sidebar switches to the History page
- Happy path: Cmd+4 keyboard shortcut switches to History tab
- Happy path: navigating to detail from History and pressing Back returns to History tab
- Edge case: switching away from History and back preserves the page state (the list reloads on mount, so this is fine)

**Verification:**
- History tab is visible and clickable in sidebar
- HistoryPage renders correctly when tab is active
- Keyboard shortcut works

---

## System-Wide Impact

- **Interaction graph:** DetailPage now has a side-effect (DB write) on mount — this is fire-and-forget and does not block rendering
- **Error propagation:** DB write failures in `addViewRecord` are silent (`.then()` without error handling) — consistent with `isFavorite` on line 58. The detail page rendering is independent of the history write
- **Unchanged invariants:** All existing tabs (Search, Favorites, Settings) work identically. The keyboard shortcuts shift: existing Cmd+1/2/3 remain, Cmd+4 is added. No existing behavior is modified

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| v2 migration conflicts with existing v1 in production builds | Tauri plugin-sql's `Migration` runner handles sequential versioning — adding version 2 after existing version 1 is the supported pattern |
| History page initial load flickers on slow DB reads | `LoadingSkeleton` handles this, matching the pattern used by FavoritesPage |

---

## Documentation / Operational Notes

- The `view_history` table uses `INSERT OR REPLACE` — this means if the DB schema changes in the future (adding columns), the INSERT statement needs to include all columns explicitly (which it already does via the type-safe `addViewRecord` function)

---

## Sources & References

- **Existing DB pattern:** `src/lib/db/favorites.ts`
- **Existing page pattern:** `src/lib/pages/FavoritesPage.svelte`
- **Migration pattern:** `src-tauri/src/lib.rs`
