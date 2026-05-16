---
title: Fix search state loss when switching tabs and returning
type: fix
status: active
date: 2026-05-16
---

# Fix search state loss when switching tabs and returning

## Summary

Keep SearchPage (and other tab pages) mounted in the DOM when switching tabs, so that search results, detail view state, and scroll position are preserved when the user navigates back.

## Problem Frame

When the user searches for repos, views a detail, then clicks a sidebar tab (e.g., Favorites) and clicks back to Search, the SearchPage component is destroyed and recreated by `{#if}` + `{#key}` in App.svelte. All local state (results, query, selectedRepo, pagination) is lost.

## Requirements

- R1. Search results and query must survive tab switches (Search → Favorites → Search)
- R2. Other tab pages (Favorites, Settings) should share the same lifetime behavior
- R3. Visual layout should remain clean — only one tab panel visible at a time

## Scope Boundaries

- This fix changes only the mount/lifetime strategy in App.svelte. No state is lifted out of SearchPage into stores or parent components.
- The fade transition (`transition:fade`) will be removed since it depends on mount/unmount. This is acceptable — the gain in state preservation outweighs the animation.
- No changes to component internals of SearchPage, FavoritesPage, or SettingsPage.

## Implementation Units

- U1. **Switch from conditional `{#if}` to CSS `hidden` in App.svelte**

**Goal:** Keep SearchPage, FavoritesPage, and SettingsPage mounted at all times, using `hidden` class to show only the active tab

**Requirements:** R1, R2, R3

**Dependencies:** None

**Files:**
- Modify: `src/App.svelte`

**Approach:**
- Remove `{#key activeTab}` wrapper
- Replace `{#if}` block with three `div` containers, each wrapping one page component
- Use `class:hidden={activeTab !== "search"}` (and equivalents for favorites/settings) to keep only the active tab visible
- Remove `transition:fade` since it depends on mount/unmount

**Patterns to follow:**
- Tailwind `hidden` class (display: none) for hiding inactive panels

**Test scenarios:**
- Happy path: search → results appear → switch to Favorites → switch back → results are still there
- Happy path: view detail → switch to Settings → switch back → still viewing the same detail
- Edge case: all three hidden classes should be mutually exclusive — exactly one panel is visible at any time

**Verification:**
- SearchPage retains its local state (results, query, selectedRepo, page, etc.) when switching tabs and returning
- FavoritesPage retains its scroll position and loaded data
- SettingsPage retains any unsaved form state
- Only one tab panel is visible at a time
- No layout regressions (hidden panels don't take up space)
