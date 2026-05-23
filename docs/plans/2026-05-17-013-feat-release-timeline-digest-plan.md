---
title: feat: Release timeline view and weekly digest
type: feat
status: active
date: 2026-05-17
origin: docs/brainstorms/ghunter-release-timeline-digest-requirements.md
---

# Release Timeline View and Weekly Digest

## Summary

Add two information-dense views on top of existing data: a **vertical release timeline** as a view toggle on the Updates page (grouping releases into weekly buckets) and a **weekly digest section** on both Dashboard and Updates that surfaces the past week's release activity, quiet repos warnings, and star count changes. Both features use existing `release_inbox` + `favorites` data with zero schema changes.

---

## Problem Frame

The Updates page is a flat list — functional but timeline-blind. Users tracking 20+ repos lose the sense of weekly release cadence. The Dashboard shows static aggregates with no temporal narrative. A developer needs both a chronological scan (timeline) and a periodic summary (digest) to catch up between visits. Both can be built from data already in the local DB plus lightweight live API calls. (see origin: `docs/brainstorms/ghunter-release-timeline-digest-requirements.md`)

---

## Requirements

- R1. Updates page header gets a three-way segmented toggle: List / Timeline / Digest. (origin R1)
- R2. Timeline view groups `release_inbox` entries into weekly buckets in descending order with sticky week headers. (origin R2)
- R3. Each timeline card shows repo name, version tag, source badge, time-relative timestamp, unread dot, expandable release notes, and download button. (origin R3, R4, R5, R6)
- R4. Timeline cards auto-mark as read on click; unread count updates. (origin R6)
- R5. Platform filter applies to all three views. (origin R7)
- R6. Dashboard gains a "Week in Review" section at the bottom, visible only when there is at least 1 release in past 7 days or 1 stale repo (no release in 30+ days). (origin R9)
- R7. Dashboard section shows: this week's releases (bullet list with version tag + source badge) and quiet repos (no release for 30+ days). (origin R10, R11)
- R8. Each digest item is clickable and navigates to repo detail. (origin R12)
- R9. Updates page Digest view shows same content as Dashboard digest but full-page layout, with star change indicator (delta from live API). (origin R13, R14)
- R10. Digest is computed on-demand, not persisted. (origin R15)
- R11. All new surfaces respect dark/light theme and proper loading/empty/error states. (origin R16)
- R12. All new text is i18n-ready with English and Chinese translations. (origin R17)

**Origin actors:** A1 (User)
**Origin flows:** F1 (View Release Timeline), F2 (View Weekly Digest)
**Origin acceptance examples:** AE1, AE2, AE3, AE4

---

## Scope Boundaries

- **Star history charts / trend visualizations** are not included — star change is a single text delta, not a chart. Belongs in existing analytics plan.
- **Persisted digest snapshots** are not included — computed on-demand each view load.
- **Email or push notification delivery** of digest is not included.
- **Tags/labels integration** in timeline (e.g., filter by tag) not included — tracked in separate tags plan.
- **AI-generated summaries** of release notes are not included.
- **Multi-repo comparison** is not included.
- **No new database tables or migrations** — timeline is pure view transformation; digest is on-demand computation.

---

## Context & Research

### Relevant Code and Patterns

- **UpdatesPage.svelte** (`src/lib/pages/UpdatesPage.svelte`): Current list view with platform filter badges, entry expansion, download button, mark-as-read. Uses `getInboxEntries(page)` with 50-per-page pagination. All entries stored in `$state<InboxEntry[]>`. Platform filter uses segmented button pattern (`bg-blue-600` for active). `timeAgo()` helper for relative timestamps.
- **DashboardPage.svelte** (`src/lib/pages/DashboardPage.svelte`): Sections rendered conditionally via `{#if}` blocks. Data loaded in `loadAll()` via `Promise.all()` from `src/lib/db/analytics.ts`. Uses `LoadingSkeleton`, `ErrorState`, `EmptyState` components. Section pattern: `bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4`.
- **release_inbox.ts** (`src/lib/db/release_inbox.ts`): `getInboxEntries(page)` returns all entries sorted by `published_at DESC`. `InboxEntry` type includes `id`, `repo_id`, `repo_full_name`, `tag_name`, `release_name`, `body`, `html_url`, `published_at`, `fetched_at`, `source`. `markAsRead()`, `markAllAsRead()`, `isEntryRead()` all exist.
- **i18n pattern** (`src/lib/i18n/en.ts`, `zh-CN.ts`): Keys organized under top-level section namespaces (e.g. `updates.*`, `dashboard.*`). Accessed via `t("updates.title")` function. Both files need parallel changes.
- **Sidebar.svelte** (`src/lib/components/Sidebar.svelte`): Navigation tabs via `onTabChange(tab.id)` — view toggles within UpdatesPage are internal component state, not new sidebar items.
- **Favorite data**: `loadFavorites()` returns `Favorite[]` with `owner`, `full_name`, `stars` (star count at time of favoriting). Used in `src/lib/stores/favorites.ts`.

### Institutional Learnings

No relevant learnings found in `docs/solutions/`.

---

## Key Technical Decisions

- **View toggle as internal state, not routing**: The List/Timeline/Digest switch is a `$state<"list" | "timeline" | "digest">` variable in UpdatesPage, not a sidebar navigation change. This minimizes scope and shares all data fetching logic.
- **View toggle on its own row**: The segmented toggle (List/Timeline/Digest) gets its own toolbar row between the title bar and the platform filter, rather than being crammed into the header. Prevents 5-button clutter.
- **Timeline auto-loads all pages on switch**: When switching to timeline view, the component automatically loads all remaining pages of `getInboxEntries()` (up to `MAX_ROWS=200`). The user sees a brief loading indicator while pages load, then the full grouped timeline renders.
- **Digest computed on-demand in a lightweight module**: A new `src/lib/stores/digest.ts` module computes digest data by querying `release_inbox` + `favorites` + live GitHub API (for star delta). Cached in component state during the session.
- **Digest component inlined in both DashboardPage and UpdatesPage**: Instead of a shared component, digest UI is rendered inline in each page using the same digest data from `digest.ts`. The Dashboard uses compact layout, Updates uses full-page layout. This avoids premature abstraction since the two layouts diverge significantly (unique nav patterns, star delta only in Updates, different data-fetching needs).
- **Stale repo detection uses dedicated SQL query**: `SELECT repo_id, published_at FROM release_inbox GROUP BY repo_id HAVING MAX(published_at) < datetime('now', '-30 days')` for quiet repos. Not just JS filtering.
- **Star delta fetched live per repo on digest render**: Calls `getAdapter(source).getRepo(owner, repoName)` and compares current stars with stored `stars` field in favorites. Falls back silently on API error.
- **App-level detail overlay for cross-page navigation**: Dashboard digest items and Updates digest items navigate to repo detail through a shared App-level mechanism (see U5).

---

## Implementation Units

- U1. **i18n and infrastructure**

**Goal:** Add all translation keys needed by timeline and digest features, and add the view toggle mechanism to UpdatesPage.

**Requirements:** R1, R12

**Dependencies:** None

**Files:**
- Modify: `src/lib/i18n/en.ts`
- Modify: `src/lib/i18n/zh-CN.ts`
- Modify: `src/lib/pages/UpdatesPage.svelte`

**Approach:**
- Add to `updates.*` namespace in both i18n files:
  - `viewList`, `viewTimeline`, `viewDigest` — view toggle labels
  - `weekHeader` — weekly bucket header format (e.g., "Mon May 11 — Sun May 17")
- Add to `dashboard.*` namespace:
  - `weekInReview` — section title
  - `thisWeeksReleases` — section label for this week's releases
  - `quietRepos` — section label for stale repos
  - `noReleaseDays` — "No release for {d} days"
  - `starChange` — "+{count} stars this week"
- Add view toggle to UpdatesPage: add `viewMode` state variable (`"list" | "timeline" | "digest"`). Add a dedicated toggle row between the title bar and the platform filter — a segmented button group (rounded-full, bg-blue-600 when active) with three options: List / Timeline / Digest. This is its own row, not part of the header button group, avoiding 5-button clutter.
- Default view mode is `"list"` for existing users. View mode is session-local (Svelte state, not persisted).

**Patterns to follow:**
- Platform filter buttons in UpdatesPage for toggle button styling
- Existing i18n key nesting pattern in `en.ts` / `zh-CN.ts`

**Test scenarios:**
- Happy path: View toggle renders three buttons. Clicking each updates `viewMode` correctly.
- Edge case: Default viewMode is `"list"` on initial render.
- Integration: Changing view mode does not re-fetch data (only re-renders).

**Verification:**
- Toggle buttons visible, correctly labeled with i18n text, click switches mode without errors.

---

- U2. **Timeline view rendering**

**Goal:** Implement the weekly grouped timeline as a conditional render branch in UpdatesPage when `viewMode === "timeline"`.

**Requirements:** R2, R3, R4, R5

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/UpdatesPage.svelte`

**Approach:**
- On switch to timeline view (`viewMode === "timeline"`), auto-load all remaining pages of inbox data:
  - If `hasMore` is true, call `loadPage(2)`, `loadPage(3)`, etc. sequentially until `hasMore` is false or entries reach `MAX_ROWS=200`.
  - Show a loading indicator ("Loading all releases...") during the multi-page fetch.
  - Cache the loaded entries — list view inherits the same extended dataset.
- Add a `groupedByWeek` derived function that takes the current `filtered` entries and groups them into weekly buckets.
  - Week definition: Monday–Sunday. Compute week start from `published_at`.
  - Each bucket: `{ weekLabel: string, startDate: string, endDate: string, entries: InboxEntry[] }`
  - Sort buckets descending by week start.
  - Render underneath the view toggle row with a conditional `{#if viewMode === "timeline"}` block.
- Each week group renders:
  - A sticky week header (e.g. "Mon May 11 — Sun May 17") — uses CSS `position: sticky; top: 0` within the scroll container.
  - Release cards below it, same visual style as the list view cards but with a condensed layout (less vertical padding, smaller text).
  - Card shows: unread dot, repo name, tag_name, source badge, time-relative timestamp.
  - Click to expand release notes body (same collapse mechanism as list view).
  - Download button reuses existing `handleDownload()`.
- Unread marking, expansion, and download reuse existing handlers from list view.
- Platform filter applies to timeline view the same way as list (data is already filtered).

**Patterns to follow:**
- Existing list view card layout for timeline card styling
- Existing `timeAgo()` helper for relative timestamps
- Existing expand/collapse pattern (`expanded` Set, `toggleExpand`)

**Test scenarios:**
- Happy path: With 3 entries from this week and 2 from last week, timeline shows 2 week groups with correct entry counts.
- Edge case: All entries from the same week — single group (no empty weeks).
- Edge case: No entries — timeline area renders as empty state (same as list).
- Edge case: Single entry — one week group with one card.
- Edge case: Only 50 entries loaded at first (page 1); switching to timeline auto-loads pages 2+ until hasMore=false.
- Integration: Marking a card as read in timeline view updates the unread count correctly.
- Integration: Switching back to list view after timeline auto-loading — list view now shows the extended dataset (all loaded pages).

**Verification:**
- Entries appear sorted into correct week buckets. Week headers display correctly. Download and mark-read work the same as list view.

---

- U3. **Digest data layer and Dashboard section**

**Goal:** Create a module that computes weekly digest data, and add the "Week in Review" section to DashboardPage.

**Requirements:** R6, R7, R8, R10, R11

**Dependencies:** U1 (U3 renders labels using i18n keys defined in U1)

**Files:**
- Create: `src/lib/stores/digest.ts`
- Modify: `src/lib/pages/DashboardPage.svelte`
- New (for app-level nav): `src/lib/stores/navigation.ts` (add `selectedDetailRepo` state to existing store)

**Approach:**

`src/lib/stores/digest.ts`:
```typescript
export interface DigestData {
  weeklyReleases: WeeklyRelease[];
  quietRepos: QuietRepo[];
}

export interface WeeklyRelease {
  repoId: number;
  repoFullName: string;
  tagName: string;
  publishedAt: string;
  source: string;
}

export interface QuietRepo {
  repoId: number;
  repoFullName: string;
  daysSinceLastRelease: number;
  source: string;
}
```

Functions:
- `computeDigest(): Promise<DigestData>` — queries `release_inbox` for entries published within the past 7 days (weekly releases) via `SELECT * FROM release_inbox WHERE published_at >= datetime('now', '-7 days')`. For quiet repos, uses a dedicated GROUP BY query: `SELECT repo_id, repo_full_name, MAX(published_at) as latest_release, source FROM release_inbox GROUP BY repo_id HAVING latest_release < datetime('now', '-30 days')`. Caches result in module-level variable; call sites refresh as needed.

DashboardPage changes:
- Import `computeDigest` from digest store.
- Add `digestData` state variable.
- Add a `fetchDigest()` call alongside the existing `loadAll()` (parallel).
- Render the "Week in Review" section **above** "Recent Activity" and **below** weekly activity chart — digest is actionable summary, not archival log.
- Section layout: same card pattern as other Dashboard sections. Sub-sections for "This week's releases" and "Quiet repos".
- Each line item is clickable: set `selectedDetailRepo` on the navigation store (`src/lib/stores/navigation.ts`) to trigger the app-level detail overlay (see U5).
- Dark/light theme: existing Tailwind classes apply.

**Patterns to follow:**
- DashboardPage existing section pattern (`bg-white dark:bg-gray-900 border border-gray-200... rounded-xl p-4`)
- Time helpers from UpdatesPage (`timeAgo()`)
- Navigation pattern: DetailPage receives a repo via `selectedRepo` state in parent components

**Test scenarios:**
- Happy path: 2 releases in past 7 days, 1 repo with last release 45 days ago → digest shows 2 weekly releases and 1 quiet repo.
- Edge case: No releases in past 7 days, no stale repos → digest section absent from Dashboard.
- Edge case: Only quiet repos (no recent releases) → section shows only "Quiet repos" subsection.
- Edge case: Only recent releases (no quiet repos) → section shows only "This week's releases".
- Integration: Digest computation does not block Dashboard's other sections from rendering (use separate async/await).

**Verification:**
- Dashboard shows digest section with correct data when relevant entries exist. Section absents itself when nothing to show. Clicking an item navigates correctly.

---

- U5. **App-level detail overlay for cross-page navigation**

**Goal:** Add a shared mechanism that allows any page (Dashboard, Updates) to open a repo detail overlay without navigating away.

**Requirements:** R8, R12

**Dependencies:** None

**Files:**
- Modify: `src/lib/stores/navigation.ts` (add `selectedDetailRepo`)
- Modify: `src/App.svelte` (conditionally render DetailPage)

**Approach:**
- Add a `selectedDetailRepo` writable store value to the existing `src/lib/stores/navigation.ts` (or a new store). Type: `Repo | null`.
- In `src/App.svelte`, add a conditional overlay that renders `<DetailPage>` when `selectedDetailRepo` is non-null:
  - Overlay is a full-height right pane that slides in, matching how FavoritesPage/TrendingPage currently show details (inline conditional render with `{#if selectedRepo}`).
  - Include a back button/close handler that sets `selectedDetailRepo` back to null.
- Any page (DashboardPage, UpdatesPage) can trigger the overlay by importing the store and setting `selectedDetailRepo.set(repo)`.
- The overlay shares the same `<DetailPage>` component — no new rendering code needed.

**Patterns to follow:**
- Existing DetailPage usage in FavoritesPage and TrendingPage (conditional render + back handler)
- Existing navigation store structure in `src/lib/stores/navigation.ts`

**Test expectation: none — this is scaffolding/infrastructure with no behavioral change of its own.**

**Verification:**
- Setting `selectedDetailRepo` from any component opens the detail overlay. Pressing back/close clears it.

---

- U4. **Updates digest view and star change indicator**

**Goal:** Add the full-page digest view to UpdatesPage as the third view mode, with live star delta computation for each repo.

**Requirements:** R9, R5, R11

**Dependencies:** U1, U3, U5

**Files:**
- Modify: `src/lib/pages/UpdatesPage.svelte`
- Modify: `src/lib/stores/digest.ts` (add star delta)

**Approach:**

UpdatesPage changes:
- Add conditional render branch for `viewMode === "digest"`, reusing the digest data from `src/lib/stores/digest.ts`.
- Layout: full-page, not a compact card. Use the same digest data structure as Dashboard but with a less condensed layout.
- Provide click navigation via the app-level `selectedDetailRepo` store (see U5) — same mechanism as Dashboard.
- Add star change indicator: for each weekly release repo, call `getAdapter(source).getRepo(owner, repo)` to get current star count, compare with stored stars from favorites (`loadFavorites().find(f => f.repo_id === id)?.stars`). Show e.g. "+230 stars this week" or "−12 stars this week".
  - Fetch star deltas lazily and independently (parallel promises).
  - Cache per-session (component state) to avoid repeated API calls.
  - Graceful fallback: if API errors out, silently omit the star indicator for that repo.
- Same platform filter applies.
- Digest view area: separate from list/timeline content area, same scroll container.

`digest.ts` changes:
- Add `fetchStarDelta(repoId: number, owner: string, repoName: string, source: string): Promise<number | null>` function.
- Returns `null` on API error.

**Patterns to follow:**
- `handleDownload()` pattern from existing UpdatesPage for download button in digest view
- `getAdapter(source).getRepo(owner, repoName)` from DetailPage
- `timeAgo()` for relative timestamps

**Test scenarios:**
- Happy path: Digest view shows this week's releases with star deltas for repos where API succeeds.
- Edge case: Star fetch fails for one repo (API error) → star delta silently omitted for that repo only; other repos' deltas still shown.
- Edge case: No weekly releases and no quiet repos → digest view shows "No updates" empty state.
- Integration: Switching between List, Timeline, and Digest views only re-renders content — no data re-fetch on every switch (digest data fetched once on entry to digest view).
- Edge case: Platform filter changes in digest view — digest re-computes with filtered release data.

**Verification:**
- Digest view renders correct data. Star deltas display where API succeeds, absent where it fails. Platform filter applies correctly. Empty state works.

---

## System-Wide Impact

- **Interaction graph:** UpdatesPage now has three render branches. The platform filter, mark-read, and download handlers are shared across all three — no code duplication.
- **Error propagation:** Star delta API failures are silent (null returned, indicator omitted). Digest data from local DB cannot fail meaningfully (already hydrated).
- **State lifecycle risks:** View mode is session-local Svelte state, not persisted — safe and cheap.
- **Integration coverage:** Digest computation (U3) touches DB + GitHub API + favorites cache. The `computeDigest()` function should be tested manually via UI.
- **Unchanged invariants:** List view behavior is completely unchanged. Existing sidebar navigation, i18n system, theme system, Dashboard sections all unchanged.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Star delta fetch hits API rate limit for users with many favorites | Fetches are parallel but sequential per repo. With 50 favorites and 5000 req/h GH token limit, safe. Free GitHub API (60 req/h) may throttle — star indicator gracefully omitted on failure. |
| Digest computation is slow with large favorite lists | Digest computation is local DB + JS grouping, O(n) in favorite count. For 200+ favorites still < 100ms. Star delta is the only network-bound part and runs independently. |
| Timeline week header sticky positioning breaks in nested scroll containers | Test with `position: sticky; top: 0` inside the scrollable `.overflow-y-auto` parent. Fallback: remove stickiness and use static headers if CSS fails. |

---

## Sources & References

- **Origin document:** [docs/brainstorms/ghunter-release-timeline-digest-requirements.md](../brainstorms/ghunter-release-timeline-digest-requirements.md)
- Related code: `src/lib/pages/UpdatesPage.svelte`, `src/lib/pages/DashboardPage.svelte`, `src/lib/db/release_inbox.ts`, `src/lib/stores/favorites.ts`
- Related plan: `docs/plans/2026-05-17-012-feat-favorites-tags-plan.md` (adjacent — tags could layer onto timeline later)
