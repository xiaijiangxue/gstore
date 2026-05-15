---
title: Fix release asset download not responding
type: fix
status: active
date: 2026-05-16
---

# Fix release asset download not responding

## Summary

Expand `~` in the download directory path before passing it to the Rust backend, and show download error states in the UI so the user knows when a download fails.

## Problem Frame

Clicking "Download" on a release asset appears to do nothing because:

1. The default download directory `~/Downloads` is not expanded — `~` is a shell feature, but `tokio::fs::File::create` receives it as a literal tilde character and fails to create the file
2. When the Rust backend returns an error, the `catch` block in `downloadAsset` sets the store state to `"error"`, but `ReleasesList.svelte` only checks for `"downloading"` status — so the button silently reverts to its initial state with no feedback

## Requirements

- R1. Clicking "Download" on any release asset must actually download the file to the user's home Downloads directory
- R2. A failed download must display an error indication in the UI (not silently revert to the "Download" button)
- R3. The `Download` button must properly handle the async call and not block the UI

## Scope Boundaries

- This fix only addresses the download initiation path and error display. Download progress tracking is already wired correctly.
- No changes to the Rust backend (`src-tauri/src/download.rs`) are required — the path expansion happens on the frontend.

## Implementation Units

- U1. **Expand `~` in download directory and fix duplicate setting lookup**

**Goal:** Ensure `~/Downloads` resolves to the actual home directory path before calling `invoke`, and eliminate the duplicate `getSetting` call.

**Requirements:** R1

**Dependencies:** None

**Files:**
- Modify: `src/lib/downloads.ts`

**Approach:**
- Use `@tauri-apps/api/path`'s `homeDir()` to resolve `~` to the actual home directory path
- Create a helper `resolvePath(path: string)` that replaces a leading `~` with the home directory
- Fix the duplicate `getSetting("downloadDir")` call — should only call it once
- The Rust backend already receives the expanded path and works correctly

**Patterns to follow:**
- The existing pattern of using `@tauri-apps/api` imports in `src/lib/github/client.ts` and `src/lib/stores/settings.ts`

**Test scenarios:**
- Happy path: if `getSetting("downloadDir")` returns `null`, `resolvePath("~/Downloads")` produces `/Users/xxx/Downloads` (full home path)
- Happy path: if `getSetting("downloadDir")` returns `"/Users/foo/bar"`, the path is used as-is
- Edge case: if `homeDir()` call fails, fall back to `"~/Downloads"` as before (preserving current behavior)

**Verification:**
- `downloadAsset` sends an expanded absolute path (no `~`) to the Rust backend
- The download actually writes to the correct directory

- U2. **Display download error state in ReleasesList**

**Goal:** Show an error message/tooltip when a download fails, so the user gets feedback instead of the button silently reverting.

**Requirements:** R2, R3

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/ReleasesList.svelte`

**Approach:**
- Expand the `downloading` reactive map to track all three states: `"downloading"`, `"completed"`, and `"error"`
- For `"error"` assets, show a small error message with the asset name and a "Retry" button
- For `"completed"` assets, show a checkmark or "Downloaded" label
- For `"downloading"` assets, keep the existing `DownloadProgress` component
- Otherwise, show the "Download" button

**Patterns to follow:**
- Existing `LoadingSkeleton` and `ErrorState` error display patterns

**Test scenarios:**
- Happy path: download succeeds → progress bar → checkmark/"Downloaded" label
- Error path: download fails → error message with asset name and retry button appears
- Retry: click error's retry button → initiates a new download call

**Verification:**
- After a failed download attempt, the UI shows an error state instead of silently showing "Download" again
- After download completes, the UI shows a completed state
