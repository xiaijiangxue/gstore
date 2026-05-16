---
title: feat: Add a download management center
type: feat
status: active
date: 2026-05-16
---

# feat: Add a download management center

## Summary

Turn the current download list into a real management surface. Users should be able to see active, completed, failed, and cancelled downloads in one place, retry failures, cancel active jobs, reveal finished files, and clear old records without deleting the actual files.

## Problem Frame

GHunter can already start downloads and record them, but the current downloads screen is mostly passive history. Users who download several assets need a place to monitor progress, recover from failures, and tidy up old records without jumping back to the release page for every action.

Without management actions, the download record is useful for audit but not for day-to-day control. The app feels like it can start a download, but not really help users manage the result.

## Requirements

**Download states and visibility**
- R1. The Downloads page must distinguish active, completed, failed, and cancelled downloads.
- R2. Active downloads must continue to show live progress while they are running.
- R3. Completed downloads must remain visible in history until the user removes them.

**Download actions**
- R4. Active downloads must be cancellable from the Downloads page.
- R5. Failed downloads must offer retry, using the same asset metadata that originally started the download.
- R6. Completed downloads must offer an action to reveal the downloaded file in the file manager.
- R7. Users must be able to remove a single download record from the list without deleting the downloaded file.
- R8. Users must be able to clear download records in bulk without deleting the downloaded files.

**Behavior and resilience**
- R9. The management UI must stay responsive while downloads are running.
- R10. Download state must remain available after app restart for completed, failed, and cancelled items that were persisted.

## Scope Boundaries

- This plan does not add true pause/resume or resumable partial downloads. That requires deeper transfer-state support and is deferred.
- This plan does not delete local files by default when clearing history.
- This plan does not add cloud sync or cross-device download history.
- This plan does not change the release-page download entry point, except where needed to keep actions and state in sync.

## Context & Research

### Relevant Code and Patterns

- `src/lib/pages/DownloadsPage.svelte` currently renders a read-only history list.
- `src/lib/stores/downloads.ts` already tracks active progress and terminal states in memory.
- `src/lib/downloads.ts` handles the download start, completion, failure, and cancellation flow.
- `src/lib/db/downloads.ts` persists finished download records.
- `src/lib/pages/ReleasesList.svelte` already shows progress, retry, and completed states for release assets.
- `src-tauri/src/download.rs` owns the actual transfer and cancellation behavior.

### Product Constraints

- The product strategy already frames GHunter as a lightweight GitHub desktop companion for search, download, and ongoing project management.
- The new surface should reinforce "download and manage" rather than expand into a full file manager or a general-purpose sync client.

### Existing Gaps

- The current downloads page is history-only.
- There is no UI path for clearing history or removing individual entries.
- Finished downloads do not currently provide a direct file reveal action from the history page.

## Key Decisions

- **Keep active state in memory, keep finished records in SQLite.** Active downloads are a live UI concern, while completed history is a durable record.
- **Treat cancel as a terminal action, not a pause.** This keeps the first version simple and matches the current backend capability.
- **Clear history does not delete files.** File deletion is a separate, explicit action if we ever want it.
- **Retry should reuse the original download metadata.** Users should not have to re-enter any asset details.

## Implementation Units

- U1. **Promote DownloadsPage into a management surface**

**Goal:** Replace the read-only history view with a real download center that groups active, completed, failed, and cancelled items and exposes per-item actions.

**Requirements:** R1, R2, R3, R9

**Dependencies:** None

**Files:**
- Modify: `src/lib/pages/DownloadsPage.svelte`
- Modify: `src/lib/stores/downloads.ts`

**Approach:**
- Split the page into sections for active downloads and historical records.
- Show progress for items that are currently downloading.
- Keep terminal states visible until the user removes them.
- Add empty states for each section so the page stays understandable when one bucket is empty.

**Test scenarios:**
- Happy path: an in-progress download appears in the active section with live progress.
- Happy path: a completed download remains visible after the app finishes and after the page is revisited.
- Edge case: a cancelled download still appears in history and is labeled clearly.
- Edge case: loading state does not block the rest of the page from rendering once data is available.

**Verification:**
- The page shows the right bucket for each download state.
- Progress updates keep flowing while the download is active.

---

- U2. **Add per-item cleanup actions**

**Goal:** Let users remove one record or clear the full download history without touching the downloaded files.

**Requirements:** R7, R8, R10

**Dependencies:** U1

**Files:**
- Modify: `src/lib/db/downloads.ts`
- Modify: `src/lib/pages/DownloadsPage.svelte`

**Approach:**
- Add a single-item remove action on each historical row.
- Add a bulk clear action for the full list.
- Keep file deletion out of scope for this version, so the action is safe and predictable.

**Test scenarios:**
- Happy path: removing one item deletes only that record from the list.
- Happy path: clearing history empties the list but leaves files on disk untouched.
- Edge case: clearing an already-empty list is a no-op.

**Verification:**
- Records disappear from the UI and remain gone after restart.
- Local files are still present after history cleanup.

---

- U3. **Add reveal-file and recovery actions**

**Goal:** Let users jump from a finished download to the file manager and retry failures from the same management surface.

**Requirements:** R4, R5, R6

**Dependencies:** U1

**Files:**
- Modify: `src/lib/downloads.ts`
- Modify: `src/lib/pages/DownloadsPage.svelte`
- Modify: `src/lib/pages/ReleasesList.svelte`
- Modify: `src-tauri/src/download.rs` if a new native open/reveal path is needed

**Approach:**
- Add a reveal action for completed records so the user can get to the file quickly.
- Reuse the original asset metadata to retry failed downloads.
- Keep the same retry behavior available from both the release page and the download center.

**Test scenarios:**
- Happy path: clicking reveal on a completed record opens the file manager at the downloaded file.
- Happy path: clicking retry on a failed record starts a new download using the original asset metadata.
- Edge case: invalid or missing file paths fail gracefully without breaking the page.

**Verification:**
- Completed downloads can be revealed after app restart.
- Failed downloads can be retried from the Downloads page and from the release page.

---

- U4. **Keep management actions synchronized with download lifecycle**

**Goal:** Ensure active download state, terminal history, and page actions stay consistent as downloads move through their lifecycle.

**Requirements:** R1, R2, R4, R5

**Dependencies:** U1, U3

**Files:**
- Modify: `src/lib/downloads.ts`
- Modify: `src/lib/stores/downloads.ts`
- Modify: `src/lib/pages/ReleasesList.svelte`

**Approach:**
- Make sure cancellation, failure, and completion all update the same state model.
- Preserve enough metadata in the terminal state to support retry and reveal actions.
- Keep release-page status labels aligned with the new download-center behavior.

**Test scenarios:**
- Happy path: cancel from one surface and see the same terminal state in the other surface.
- Happy path: a completed download shows the same identity everywhere it is rendered.
- Edge case: a failed download can still be retried after switching tabs.

**Verification:**
- The same asset has one coherent state across the app.
- No action leaves the UI in a stale or contradictory state.

## Success Criteria

- Users can tell at a glance which downloads are active, completed, failed, or cancelled.
- Users can recover from failed downloads without re-navigating to the release page.
- Users can clean up old records without risking their actual downloaded files.
- The download experience feels like a real management workflow, not just a passive log.

