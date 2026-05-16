---
title: GHunter Quick Win Features
type: feat
status: active
date: 2026-05-16
---

# GHunter Quick Win Features

## Summary

Add 6 quick-win features to GHunter: search debounce, download completion notifications, GitHub token health check, Cmd+5/6 keyboard shortcuts, search autocomplete from view history, and one-click download from favorites. All are self-contained, low-complexity changes that directly improve user experience with minimal implementation risk.

---

## Problem Frame

GHunter has several small but sharp usability gaps: the search fires API calls on every keystroke with no debounce, background downloads give no completion signal, token configuration can't be validated, tab switching shortcuts are incomplete, re-finding a previously viewed repo requires a full search, and downloading the latest release from favorites requires navigating through multiple pages. Each gap individually is minor, but collectively they create friction that undermines the "one tool, no browser" value proposition.

---

## Requirements

- R1. Search input must debounce API calls to avoid excess requests during typing
- R2. Native OS notification must fire when a background download completes
- R3. Settings must provide a way to test the GitHub token and see rate-limit status
- R4. Cmd+5 and Cmd+6 must switch to Downloads and Trending tabs respectively
- R5. Search input must show autocomplete suggestions from view history
- R6. Favorites list must provide a one-click download button for the latest release

---

## Context & Research

### Relevant Code and Patterns

| Feature | Key Files |
|---------|-----------|
| Search Debounce | `src/lib/pages/SearchPage.svelte` (line 164: Enter-only trigger), `src/lib/github/search.ts` |
| Download Notification | `src-tauri/Cargo.toml` (notification plugin registered), `src-tauri/src/lib.rs` (line 66: plugin init), `src-tauri/src/download.rs` (line 141: emits `download:complete`), `src/lib/downloads.ts` (listens for progress/cancelled but not complete) |
| Token Health Check | `src/lib/pages/SettingsPage.svelte` (token save/load only), `src/lib/github/client.ts` (auth headers, rate-limit parsing) |
| Keyboard Shortcuts | `src/App.svelte` (lines 70-101: existing handler for Cmd+1-4) |
| Search Autocomplete | `src/lib/pages/SearchPage.svelte`, `src/lib/db/view_history.ts` (has `getViewHistory()`, not used in search) |
| One-Click Download | `src/lib/pages/FavoritesPage.svelte`, `src/lib/downloads.ts` (downloadAsset function), `src/lib/stores/favorites.ts` |

### Institutional Learnings

- Platform-matched asset highlighting already implemented in `src/lib/releases.ts` and `src/lib/platform.ts` — the app already detects user OS and highlights matching assets. Feature #3 from the original ideation is complete and does not need work.

---

## Key Technical Decisions

- **Group search-related changes (debounce + autocomplete) into separate units** despite both touching SearchPage.svelte — they have independent behavior and verification paths, and sequencing does not matter between them.
- **Download notifications piggyback on existing `download:complete` event** — the Rust side already emits it, so the work is entirely frontend: listen for the event and call the notification plugin.
- **All features are independently ship-able** — no feature depends on another, allowing flexible sequencing and partial deployment.
- **No new Rust backend code needed** — all features are frontend-only or use existing Rust infrastructure.

---

## Implementation Units

- U1. **Cmd+5/6 Tab Shortcuts**

**Goal:** Add keyboard shortcuts for Downloads (Cmd+5) and Trending (Cmd+6) tabs to match existing Cmd+1-4 pattern.

**Requirements:** R4

**Dependencies:** None

**Files:**
- Modify: `src/App.svelte` (keydown handler, lines 73-95, already handles both `e.metaKey` and `e.ctrlKey`)

**Approach:**
- Add two new `case` branches in the existing `switch(e.key)` handler

**Test scenarios:**
- Happy path: pressing Cmd+5 switches to "downloads" tab, Cmd+6 switches to "trending" tab
- Edge case: Cmd+5 or Cmd+6 pressed when tab is already active (no-op, consistent with existing behavior)

**Verification:**
- Cmd+5 navigates to Downloads tab
- Cmd+6 navigates to Trending tab

---

- U2. **Search Debounce**

**Goal:** Wrap search input in a 300ms debounce timer so API calls don't fire on every keystroke.

**Requirements:** R1

**Dependencies:** None

**Files:**
- Modify: `src/lib/pages/SearchPage.svelte` (replace Enter-only trigger with debounced auto-search)

**Approach:**
- Replace the `onkeydown` Enter-only handler: retain a minimal `onkeydown` that only fires on Enter (ignore all other keys) for immediate search
- Add a parallel `$effect` on `query` for debounced auto-search on all other input with 300ms debounce
- On Enter press: cancel any pending debounce timer via `clearTimeout`, then call `handleSearch()` directly — prevents double search
- Maintain existing `searchRequestId` race-condition guard

**Patterns to follow:**
- Existing `searchRequestId` guard at line 52-56 of SearchPage.svelte

**Test scenarios:**
- Happy path: typing "react" triggers exactly one search call 300ms after typing stops (not 5 calls for each character)
- Edge case: rapidly deleting and retyping only fires one search after the last keystroke
- Error path: empty query after debounce does not trigger search

**Verification:**
- API calls are reduced by ~80% during fast typing
- Search still works on Enter keypress for immediate results

---

- U3. **Download Completion Notification**

**Goal:** Fire a native OS notification when a background download completes, using the already-registered `tauri-plugin-notification`.

**Requirements:** R2

**Dependencies:** None

**Files:**
- Modify: `src/lib/downloads.ts` (add `download:complete` event listener in `ensureEventListeners()`)

**Approach:**
- Import `isPermissionGranted`, `requestPermission`, `sendNotification` from `@tauri-apps/plugin-notification`
- Add listener for `download:complete` event in `ensureEventListeners()`
- Wrap notification-specific code in try/catch to avoid breaking other event listeners if the plugin import fails at runtime
- On event: check permission (request if needed), then send notification with repo full_name and asset name
- Add a placeholder click handler (e.g., console.log) for future "click to open downloads tab" behavior
- Notification capability `notification:default` already exists in `src-tauri/capabilities/default.json`

**Patterns to follow:**
- Existing event listeners for `download:progress` and `download:cancelled` at lines 22-30

**Test scenarios:**
- Happy path: download completes -> notification appears with correct repo name and file name
- Edge case: notification permission not yet granted -> requested before sending
- Edge case: notification permission denied -> no notification, no crash

**Verification:**
- OS notification appears when a download finishes
- No new Rust code or dependencies needed

---

- U4. **GitHub Token Health Check**

**Goal:** Add a "Test Connection" button in Settings that validates the GitHub token and shows rate-limit status.

**Requirements:** R3

**Dependencies:** None

**Files:**
- Modify: `src/lib/pages/SettingsPage.svelte` (add test button + status display)
- Add: `src/lib/github/health.ts` (new module for health check API call)

**Approach:**
- Create `health.ts` with `checkTokenHealth()` that calls `GET /user` via `githubFetch` and returns `{ login, rateLimitRemaining, rateLimitReset }`
- Pass the in-memory token value directly to `checkTokenHealth()` rather than reading from the store — avoids race where newly-typed token hasn't been persisted yet
- Add a 5-second AbortController timeout to prevent infinite loading state on network hang
- In SettingsPage: add "Test Connection" button below the token input. Button disabled/greyed when no token is configured (detected client-side from `token` variable)
- Button states: idle -> loading -> success (green: "Connected as {login}, {N} requests remaining") or error (red: error message)
- Note near the button: "Each check consumes 1 API request."

**Patterns to follow:**
- `src/lib/github/client.ts` for `githubFetch` usage and header parsing pattern
- Existing SettingsPage save/browse button patterns

**Test scenarios:**
- Happy path: valid token -> shows "Connected as {username}, {N} requests remaining"
- Happy path: no token (anonymous) -> shows "No token configured — 60 req/hr limit"
- Error path: invalid/expired token -> shows "Authentication failed: {error}"
- Error path: network error -> shows "Network error, please try again"

**Verification:**
- Button click returns meaningful status to the user in under 2 seconds
- No false positives (valid token reported as valid, invalid reported as invalid)

---

- U5. **One-Click Download from Favorites**

**Goal:** Add a "Download latest" button to each favorite card that finds and downloads the platform-matched release asset without navigating to the detail page.

**Requirements:** R6

**Dependencies:** None

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte` (add download button after each card)
- *Optionally* modify: `src/lib/releases.ts` if `findAssetForPlatform` needs to become async or handle edge cases

**Approach:**
- Import `downloadAsset` from `../downloads` and `getPlatform` from `../platform` and `findAssetForPlatform` from `../releases`
- Add a download icon button after each `SearchResultCard` within `FavoritesPage.svelte` (not as a card child — avoids modifying the shared card component)
- Track in-flight downloads per repo ID with `let downloadingRepos = $state<Set<number>>(new Set())`, disable button while downloading
- On click: call `getPlatform()` -> fetch releases for that repo (reuse `getReleases`) -> `findAssetForPlatform(assets, platform)` -> `downloadAsset(...)`
- Show loading state on the specific button, toast on success/failure
- If `getReleases()` returns empty: show "No releases" toast. If no matching platform asset: show "No asset available for your platform" toast (never silently download a wrong-platform binary)

**Patterns to follow:**
- ReleasesList.svelte for the platform-matching download flow
- Existing `SearchResultCard` action button pattern (like the favorite toggle)

**Test scenarios:**
- Happy path: click download on a favorite with a matching platform release -> download starts, toast shown
- Edge case: favorite has no releases -> button disabled or hidden with tooltip
- Edge case: favorite has releases but no matching platform asset -> try first asset, or show "No asset for your platform" toast
- Error path: network failure fetching releases -> error toast, button re-enabled

**Verification:**
- Download starts without navigating away from FavoritesPage
- Download progress shows in Downloads tab as normal

---

- U6. **Search Autocomplete from View History**

**Goal:** When user types in the search input, show a dropdown of recently viewed repos whose names match the prefix, allowing direct navigation without a full search.

**Requirements:** R5

**Dependencies:** None (U2 and U6 both modify SearchPage.svelte with `$effect` blocks on `query` — implement sequentially to avoid merge conflicts; U2 first then U6 rebased on top)

**Approach:**
- Add `searchViewHistory(prefix: string)` to `view_history.ts` — filter in JS from `getViewHistory()` for simplicity. For datasets over 1,000 records, switch to SQLite `LIKE` query.
- In SearchPage: use a separate `$effect` on `query` (independent from U2's debounce effect) to fetch suggestions when query length >= 2. Use a 150ms debounce (shorter than U2's 300ms search debounce) so suggestions arrive before search results.
- Render suggestions as an absolutely-positioned dropdown below the search input, with explicit `z-index` above search results. If filter panel is open, close it when dropdown shows, or place dropdown below filters.
- Each suggestion shows repo icon + full_name, clicking navigates to DetailPage directly (reusing the `selectedRepo` mechanism)
- Support keyboard navigation: ArrowDown/ArrowUp to move between suggestions, Enter to select highlighted suggestion, Escape to close dropdown
- Set `aria-activedescendant` and `role="listbox"` for accessibility

**Patterns to follow:**
- `addViewRecord` import pattern already in SearchPage (line 5)
- Existing `selectedRepo` and `selectRepo()` mechanism for navigation

**Test scenarios:**
- Happy path: type "re" -> dropdown shows "react", "redux", "remix" (from history) -> click navigates to detail
- Edge case: no matching history -> empty dropdown or no dropdown shown
- Edge case: less than 2 chars typed -> no dropdown
- Integration: clicking suggestion calls `addViewRecord` just like selecting a search result

**Verification:**
- Typing in search shows matching history entries after brief delay
- Clicking a suggestion navigates to the repo detail page

---

## System-Wide Impact

- **Error propagation:** All features fail gracefully — toasts for user-facing errors, silent console.warn for non-critical ones
- **API surface parity:** No existing APIs are modified; only new frontend functionality is added
- **Unchanged invariants:** Existing search flow (Enter to trigger), download flow, settings structure, and tab system are preserved

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| U2 and U6 both modify SearchPage.svelte with `$effect` blocks on `query` — parallel implementation causes merge conflicts | Implement U2 first, rebase U6 on top; use independent timer variables |
| Component unmount during pending debounce timer (U2/U6) | Clear all timers in component `$effect` cleanup / onDestroy |
| Notification permission request may confuse users on first use | Request permission at first download completion, not on app startup |
| Token health check may reveal anonymous rate limit as too low | Handle gracefully — show status, not error |
| Autocomplete history query could be slow with large history | JS-side filter from cached history is O(n) with typical history under 500 entries — negligible |

---

## Documentation / Operational Notes

- No configuration changes needed
- New i18n keys needed: U4 needs 5 keys (`health.connected` "Connected as {login}, {N} requests remaining", `health.anonymous` "No token configured — 60 req/hr limit", `health.failed` "Authentication failed", `health.network_error` "Network error", `health.checking` "Testing connection..."). U6 needs 1 key (`search.recentlyViewed` "Recently viewed").
- Notification feature requires runtime permission (OS handles the prompt)
