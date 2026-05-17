---
title: feat: Add random discover overlay to SearchPage
type: feat
status: active
date: 2026-05-17
origin: docs/brainstorms/ghunter-discover-requirements.md
---

# feat: Add random discover overlay to SearchPage

## Summary

Add a floating action button (FAB) on SearchPage that opens a discover overlay where users set rules (language, stars range, update recency, topics) to randomly explore GitHub projects. Reuses existing SearchResultCard for results, existing DetailPage for details, and existing settings store for preset persistence. Purely frontend, zero Rust changes.

---

## Problem Frame

GHunter currently serves "I know what I'm looking for" (search) and "managing what I already have" (favorites/updates/dashboard). The exploration scenario — "I don't know what I want but I want to discover interesting projects" — has no dedicated path. Users shouldn't need a keyword to explore. Putting discovery inside the search tab with a FAB + overlay minimizes navigation overhead while keeping the feature visually accessible. (see origin: Problem Frame, Key Decisions)

---

## Requirements

- R1. FAB on SearchPage bottom-right, opens discover overlay
- R2. Overlay with filter controls: language, stars range, update recency, topics, source platform (v0 GitHub-only)
- R3. Random fetch logic: build qualifier query → `sort:stars` → `total_count` → random page in `min(total_count, 1000)/30` → pick first result (R11)
- R4. Duplicate suppression within session (R13), loading/disabled states (R12)
- R5. Preset CRUD via settings store with JSON serialization (R14-R17)
- R6. Last-used rules auto-restore (R18)
- R7. i18n keys under `discover.` namespace (see origin: Notes)
- R8. Match count display (total_count) shown to user (R10)
- R9. Error/empty states: API errors don't break overlay; empty results show friendly prompt (R20, R21)
- R10. "换一个" button shows spinner and is disabled during API calls (R12)

**Origin actors:** A1 (developer user)
**Origin flows:** F1 (discover projects), F2 (manage presets)
**Origin acceptance examples:** AE1 (basic flow), AE2 (filters work), AE3 (presets), AE4 (detail navigation)

---

## Scope Boundaries

- **GitHub-only in v0** — GitLab/Gitee platform switcher is UI-only placeholder, discover logic only works on GitHub (R9)
- **Topic qualifier with low-hit fallback** — removes ALL topic conditions when `total_count < 50`, not partial degradation (see origin: Key Decisions)
- **Presets use settings store with JSON serialization** — no new DB table or migration (see origin: Notes)
- **Not ML-based recommendation** — rule-based random sampling only (see origin: Scope Boundaries)

### Deferred to Follow-Up Work

- GitLab/Gitee discover support: future iteration after platform adapters add qualifier-based search
- Language list data source (hardcoded top-30 list recommended, exact list TBD in implementation): does not block U1-U4 structure
- "Recently updated" sort option to broaden random sample diversity: tracked in origin Scope Boundaries

---

## Context & Research

### Relevant Code and Patterns

- `src/lib/pages/SearchPage.svelte` — target integration point. Already has DetailPage overlay pattern (`selectedRepo` state, conditional rendering), search suggestions dropdown, filter panel, and tab isolation via `mountedTabs` in App.svelte. The FAB + overlay can exist entirely within SearchPage without touching App.svelte.
- `src/lib/github/search.ts` — `searchRepositories(query, page, filters)` builds qualifier query by appending `+language:...` to the query string. Discover needs a different function that builds qualifiers from rule params without a keyword.
- `src/lib/github/client.ts` — `githubFetch<T>(path)` provides the raw API call mechanism. The discover function can call this directly.
- `src/lib/pages/SearchResultCard.svelte` — reusable result card. Accepts `repo`, `isFavorite`, `onToggleFavorite`, `onSelect` props. Reusable as-is in overlay.
- `src/lib/stores/settings.ts` — `getSetting(key)` returns `string | null`, `setSetting(key, value)` stores string. Presets need JSON serialize/deserialize around these.
- `src/lib/i18n/en.ts` / `src/lib/i18n/zh-CN.ts` — feature-scoped key namespaces (search.xxx, favorites.xxx). Add `discover.xxx`.
- `src/lib/pages/DetailPage.svelte` — existing detail view, opened by `onSelect` → `selectedRepo` in SearchPage.

### Institutional Learnings

- No relevant `docs/solutions/` entries found for overlay/modal patterns in this project.

### External References

- GitHub Search API qualifier reference: `stars:>N`, `topic:NAME`, `pushed:>YYYY-MM-DD`, `language:NAME`, `sort:stars` — all supported natively in search query string.

---

## Key Technical Decisions

- **Split `discoverSearch()` into two functions in `src/lib/discover/search.ts`** — `countDiscoverResults(params)` returns total_count (1 API call, fast), `fetchRandomPage(params, totalCount)` picks random page from known count and returns results (1 API call). The overlay calls count once on filter change, caches totalCount, then calls fetchRandomPage per reroll. Each reroll costs 1 API call, not 2.
- **Overlay is a dedicated `DiscoverOverlay.svelte` component** — not inline markup in SearchPage. Keeps SearchPage readable and makes the overlay testable. SearchPage imports it and renders conditionally.
- **DetailPage return restores discover state** — SearchPage holds `discoverState` object and a `discoverWasActive` boolean flag. When `onRequestDetail` fires, `discoverWasActive` is set to `true`. When `selectedRepo` is cleared (back from DetailPage), the discover overlay reopens only if `discoverWasActive` is true. No global store needed.

---

## Implementation Units

- U1. **[Add `discoverSearch()` to search layer]**

**Goal:** Expose a function that accepts discover rule parameters, constructs a GitHub Search API qualifier query, and returns a page of results (with total_count).

**Requirements:** R1, R3, R8

**Dependencies:** None

**Files:**
- Create: `src/lib/discover/search.ts`
- Create: `src/lib/discover/types.ts` — `DiscoverParams` and `DiscoverPreset` interfaces
- Test: `src/lib/discover/search.test.ts`

**Approach:**
- `countDiscoverResults(params: DiscoverParams): Promise<number>` — calls API with minimal params to get total_count. Used once per filter change to determine pool size and cache the count
- `fetchRandomPage(params: DiscoverParams, totalCount: number): Promise<{items: Repo[], total_count: number}>` — constructs qualifier query from params (`stars:>1000 language:rust topic:cli pushed:>2025-01-01`), calls API via `githubFetch`, maps raw `GitHubRepo[]` to `Repo[]` (using map logic inline since this is a new module), computes random page = `Math.ceil(Math.random() * Math.min(Math.floor(totalCount / 30), 33))`, fetches that page, returns items. Used per reroll; totalCount is from cache
- If `totalCount > 1000`, cap random page range to `Math.floor(1000 / 30)` = 33 pages max
- Handles topic low-hit fallback: if topic qualifiers present and total_count < 50, retry without topics
- Existing `githubFetch` in `src/lib/github/client.ts` handles auth/rate-limiting

**Patterns to follow:**
- `src/lib/github/search.ts` — query string construction conventions
- `src/lib/github/types.ts` — result type mapping

**Test scenarios:**
- Happy path: valid params return results with expected qualifiers in the query
- Edge: `total_count` capped at 1000 — random page range limited to 33
- Edge: topic fallback — when topic qualifier reduces total_count < 50, query retried without topics
- Error: API returns 403/rate-limit — error propagates for overlay to display
- Error: total_count is 0 — returns empty result set, overlay shows friendly prompt (R20)

**Verification:**
- `discoverSearch()` returns correctly qualified results
- Random page stays within capped range
- Topic fallback fires correctly when count < 50

---

- U2. **[Create `DiscoverOverlay.svelte` component]**

**Goal:** The overlay UI containing filter controls, result card, and preset management.

**Requirements:** R2, R3, R5-R10

**Dependencies:** U1 (discoverSearch function)

**Files:**
- Create: `src/lib/pages/DiscoverOverlay.svelte`
- Test: `src/lib/pages/DiscoverOverlay.test.ts`

**Approach:**
- Component receives no props — all state is internal (self-contained overlay)
- Filter section: language combobox (hardcoded short list + free input), stars range (two number inputs), update recency (dropdown), topic tags (chip input), source platform (tabs/github only placeholder)
- Result section: single `SearchResultCard` displaying current item, or spinner during loading
- "换一个" button in result section — triggers `discoverSearch` → picks random item → dedup against session seen-set
- "Match count" label below filters showing total_count for current rule set
- Preset section: collapsible panel with saved preset list, save/delete/edit buttons
- Presets stored via settings store: serialize array of `DiscoverPreset` objects under key `"discover_presets"`
- Last-used rules stored under key `"discover_last_rules"`
- Event emission to parent: `onClose` and `onRequestDetail(repo: Repo)`

**Patterns to follow:**
- `SearchResultCard` usage pattern (props: repo, isFavorite, onToggleFavorite, onSelect)
- TagSelector/TagManagerModal overlay patterns for positioning/styling

**Test scenarios:**
- Happy path: open overlay, configure filters, click "换一个" → result card appears with valid repo
- Edge: all 3 retries exhausted → shows "no results, try broader filters" (R20)
- Edge: same repo returned twice → dedup Set prevents display, triggers automatic re-roll
- Error: network error during fetch → shows error state without breaking overlay (R21)
- Edge: filter change while loading → previous request aborted/ignored (race condition guard)
- Preset: save current rules → preset appears in list → click preset → filters update → reroll
- Preset: delete preset → removed from list and settings store
- Last-used: configure rules, close overlay, reopen → same rules restored (R18)

**Verification:**
- Overlay opens/closes as expected
- Filters correctly constrain random results
- "换一个" produces different repos (limited by API pool)
- Presets persist across overlay close/reopen

---

- U3. **[Integrate discover into SearchPage]**

**Goal:** Add FAB button to SearchPage and wire up overlay state management.

**Requirements:** R1, R2, R4, AE4

**Dependencies:** U2

**Files:**
- Modify: `src/lib/pages/SearchPage.svelte`
- i18n: `src/lib/i18n/en.ts`, `src/lib/i18n/zh-CN.ts`

**Approach:**
- Add `showDiscoverOverlay` state (`false` by default)
- Add FAB button rendering: fixed position bottom-right, semi-transparent, hover tooltip "随机发现"
- FAB click toggles `showDiscoverOverlay`
- When `showDiscoverOverlay` is true, render `<DiscoverOverlay>` as an overlay above the search content
- Overlay's `onClose` → `showDiscoverOverlay = false`
- Overlay's `onRequestDetail(repo)` → close overlay, set `selectedRepo = repo` (reusing existing detail flow)
- When `selectedRepo` is cleared (back from detail), set `showDiscoverOverlay = true` to restore discover
- FAB is hidden when `selectedRepo` is active (detail view) to avoid visual clutter
- i18n keys: `discover.fabTooltip`, `discover.title`, `discover.filterLanguage`, `discover.filterStars`, `discover.filterUpdated`, `discover.filterTopics`, `discover.reroll`, `discover.matchCount`, `discover.presets`, `discover.noResults`, `discover.broadenFilter`, `discover.error`, `discover.savePreset`, `discover.editPreset`, `discover.deletePreset`, `discover.presetName`, `discover.presetNamePlaceholder`

**Patterns to follow:**
- Existing `selectedRepo` overlay pattern in SearchPage (conditional rendering, setBackHandler)
- Source selector tab pattern for platform switcher in overlay

**Test scenarios:**
- Happy path: click FAB → overlay opens → interact → close → back to search
- Edge: FAB click while overlay open → overlay closes (toggle)
- Edge: Escape while overlay open → overlay closes
- Edge: open overlay → enter detail → close detail → overlay reopens with same state
- Integration: overlay repo → click detail → detail page shows → close detail → overlay restored (AE4)

**Verification:**
- FAB visible on search page, hidden when detail is showing
- Overlay state preserved across detail-view round trip

---

- U4. **[Debounce, retry, and error handling polish]**

**Goal:** Wrap UI around the edge cases and error states for a polished experience.

**Requirements:** R4, R9, R10

**Dependencies:** U2, U3

**Files:**
- Modify: `src/lib/pages/DiscoverOverlay.svelte`
- Modify: `src/lib/discover/search.ts`

**Approach:**
- `discoverSearch` calls tagged with request ID; stale responses ignored
- Retry counter exposed as UI state: show "正在重试 (x/3)" after first failed attempt
- Error states: separate network error vs. rate-limit error vs. "no matching repos" — each gets appropriate message and action (retry button vs. "relax filters" hint)
- Stars range validation in filter UI: lower > upper → inline warning, button disabled
- Session dedup uses local `Set<number>` — resets when overlay is fully closed (not just detail-view round trip). If dedup Set size reaches pool size (totalCount), stop rerolling and display "all unique results viewed" message
- Total_count cached: on filter change, fetch new count via `countDiscoverResults`; on "换一个", reuse cached count and call `fetchRandomPage`
- Preset CRUD wrapped in try/catch: on write failure, show error toast; on read failure, show empty preset list

**Patterns to follow:**
- ErrorState component pattern in SearchPage and other pages
- Loading spinner pattern in existing components

**Test scenarios:**
- Error: rate limited → error message shown with retry option
- Error: empty results → prompt to relax filters
- Edge: rapid "换一个" clicks → only last request renders (request ID guard)
- Edge: invalid star range (100 to 10) → inline validation warning, button disabled

**Verification:**
- No race conditions on rapid clicks
- All error states display meaningful messages
- Retry mechanism visible to user

---

## System-Wide Impact

- **Interaction graph:** Discover overlay lives entirely within SearchPage. No changes to App.svelte, Sidebar, or navigation store. The only cross-component interaction is the existing `selectedRepo` → `DetailPage` flow, which is reused unchanged.
- **Error propagation:** discoverSearch errors (rate-limit, network, empty results) stay inside the overlay component — no app-wide error handling changes.
- **State lifecycle:** Discover state (current rules, seen-set, presets) is local to SearchPage. Presets persist via settings store; seen-set is in-memory only and resets when overlay is fully closed.
- **Unchanged invariants:** No changes to SourceAdapter interface, search types, DB schema, Rust code, or any page outside SearchPage.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| GitHub API 1000-result cap limits randomness quality for broad queries | Documented in origin Scope Boundaries; acceptable for v0 |
| No language list decision made (hardcoded vs. dynamic) | U2 uses a hardcoded top-30 list as default; list is trivially swapable later |
| Settings store typed for strings only | JSON serialize presets as a single string key; extend store API if needed later |
| No test infrastructure in project (vitest/jest missing) | Test files are defined but framework setup (vitest + Svelte 5 config) is a prerequisite—implement first or defer testing to separate task |

---

## Sources & References

- **Origin document:** `docs/brainstorms/ghunter-discover-requirements.md`
- **Related code:** `src/lib/pages/SearchPage.svelte`, `src/lib/github/search.ts`, `src/lib/github/client.ts`, `src/lib/stores/settings.ts`, `src/lib/pages/SearchResultCard.svelte`
